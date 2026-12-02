//! Application-wide state: saved connections, their live sessions and
//! bucket lists, and the transfer engine. One entity, reachable from every
//! view through [`AppState::global`].

use std::collections::HashMap;
use std::sync::Arc;

use bucky_core::config::{Config, Connection, LoadOutcome};
use bucky_core::credentials::{self, Credentials, PlaintextStore};
use bucky_core::error::{Error, ErrorKind};
use bucky_core::paths::AppPaths;
use bucky_core::session::{Bucket, Session};
use bucky_core::transfers::Transfers;
use futures::StreamExt;
use futures::channel::mpsc;
use gpui_kit::{App, AppContext, Context, Entity, EventEmitter, Global, Task};

use crate::keyring;

/// Something that is fetched once and then shown.
#[derive(Debug, Clone, Default)]
pub enum Loadable<T> {
    #[default]
    Idle,
    Loading,
    Ready(T),
    Failed(Error),
}

impl<T> Loadable<T> {
    pub fn is_loading(&self) -> bool {
        matches!(self, Self::Loading)
    }
}

/// Where a connection's keys live.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum KeyStore {
    Keyring,
    /// `credentials.toml`, chosen when no keyring is available.
    File,
}

#[derive(Default)]
pub struct ConnectionRuntime {
    pub session: Option<Arc<Session>>,
    /// Set when no keys were found, or loading them failed.
    pub key_problem: Option<String>,
    pub buckets: Loadable<Vec<Bucket>>,
}

#[derive(Debug, Clone)]
pub enum AppEvent {
    /// A connection was edited; views showing it should reload.
    ConnectionChanged(String),
    ConnectionRemoved(String),
}

pub struct AppState {
    pub paths: AppPaths,
    pub config: Config,
    runtimes: HashMap<String, ConnectionRuntime>,
    pub transfers: Arc<Transfers>,
    /// Told to the user once, after the window opens.
    pub startup_notice: Option<String>,
    region_tx: mpsc::UnboundedSender<(String, String, String)>,
    _region_task: Task<()>,
}

struct GlobalAppState(Entity<AppState>);

impl Global for GlobalAppState {}

impl EventEmitter<AppEvent> for AppState {}

impl AppState {
    pub fn init(paths: AppPaths, cx: &mut App) -> Entity<Self> {
        let (config, startup_notice) = match Config::load(&paths) {
            Ok((config, LoadOutcome::ImportedLegacy(n))) if n > 0 => (
                config,
                Some(format!(
                    "Imported {} from the previous version. Enter the access keys again to use them.",
                    bucky_core::format::plural(n as u64, "connection", "connections")
                )),
            ),
            Ok((config, _)) => (config, None),
            Err(error) => (
                Config::default(),
                Some(format!("Your settings could not be read, so Bucky started without them: {error}")),
            ),
        };
        let transfers = Transfers::new(config.settings.parallel_transfers);
        let entity = cx.new(|cx: &mut Context<Self>| {
            let (region_tx, mut region_rx) = mpsc::unbounded::<(String, String, String)>();
            // Regions learned on the I/O threads are saved here, on the UI thread.
            let region_task = cx.spawn(async move |this, cx| {
                while let Some((connection_id, bucket, region)) = region_rx.next().await {
                    let saved = this.update(cx, |this, _| {
                        if let Some(connection) = this.config.connection_mut(&connection_id) {
                            connection.bucket_regions.insert(bucket, region);
                            this.save_config();
                        }
                    });
                    if saved.is_err() {
                        break;
                    }
                }
            });
            Self {
                paths,
                config,
                runtimes: HashMap::new(),
                transfers,
                startup_notice,
                region_tx,
                _region_task: region_task,
            }
        });
        cx.set_global(GlobalAppState(entity.clone()));
        entity
    }

    pub fn global(cx: &App) -> Entity<Self> {
        cx.global::<GlobalAppState>().0.clone()
    }

    pub fn save_config(&self) {
        if let Err(error) = self.config.save(&self.paths) {
            eprintln!("bucky: could not save settings: {error}");
        }
    }

    pub fn runtime(&self, connection_id: &str) -> Option<&ConnectionRuntime> {
        self.runtimes.get(connection_id)
    }

    pub fn runtime_mut(&mut self, connection_id: &str) -> &mut ConnectionRuntime {
        self.runtimes.entry(connection_id.to_owned()).or_default()
    }

    /// Bucket names to show for a connection: listed ones plus pinned ones.
    pub fn bucket_names(&self, connection: &Connection) -> Vec<String> {
        let mut names: Vec<String> = match self.runtimes.get(&connection.id).map(|r| &r.buckets) {
            Some(Loadable::Ready(buckets)) => buckets.iter().map(|b| b.name.clone()).collect(),
            _ => Vec::new(),
        };
        for pinned in &connection.pinned_buckets {
            if !names.contains(pinned) {
                names.push(pinned.clone());
            }
        }
        names.sort();
        names
    }

    /// The live session for a connection, loading its keys first if needed.
    pub fn session(&mut self, connection_id: &str, cx: &mut Context<Self>) -> Task<Result<Arc<Session>, Error>> {
        if let Some(session) = self.runtimes.get(connection_id).and_then(|r| r.session.clone()) {
            return Task::ready(Ok(session));
        }
        let Some(connection) = self.config.connection(connection_id).cloned() else {
            return Task::ready(Err(Error::invalid("This connection no longer exists")));
        };
        let keyring = keyring::read(&credentials::keyring_url(connection_id), keyring::label(&connection.name), cx);
        let plaintext = PlaintextStore::new(&self.paths);
        cx.spawn(async move |this, cx| {
            let from_keyring = match keyring.await {
                Ok(Some((user, secret))) => Credentials::from_keyring(user, &secret),
                _ => None,
            };
            let found = match from_keyring {
                Some(found) => Some(found),
                None => {
                    plaintext.load(&connection.id).map_err(|e| Error::local("Could not read credentials.toml", &e))?
                }
            };
            let result = match found {
                Some(found) => Session::new(&connection, found),
                None => Err(Error::new(ErrorKind::Credentials, "No access keys are saved for this connection")),
            };
            this.update(cx, |this, cx| {
                let tx = this.region_tx.clone();
                let runtime = this.runtime_mut(&connection.id);
                match &result {
                    Ok(session) => {
                        let id = connection.id.clone();
                        session.on_region_learned(move |bucket, region| {
                            let _ = tx.unbounded_send((id.clone(), bucket.to_owned(), region.to_owned()));
                        });
                        runtime.session = Some(session.clone());
                        runtime.key_problem = None;
                    }
                    Err(error) => runtime.key_problem = Some(error.message().to_owned()),
                }
                cx.notify();
            })
            .map_err(|_| Error::cancelled())?;
            result
        })
    }

    /// Fetch a connection's bucket list (unless it is already loading).
    pub fn load_buckets(&mut self, connection_id: &str, cx: &mut Context<Self>) {
        let runtime = self.runtime_mut(connection_id);
        if runtime.buckets.is_loading() {
            return;
        }
        runtime.buckets = Loadable::Loading;
        cx.notify();
        let session = self.session(connection_id, cx);
        let id = connection_id.to_owned();
        cx.spawn(async move |this, cx| {
            let result = match session.await {
                Ok(session) => bucky_core::spawn(async move { session.list_buckets().await })
                    .await
                    .unwrap_or_else(|e| Err(Error::new(ErrorKind::Service, e.to_string()))),
                Err(error) => Err(error),
            };
            let _ = this.update(cx, |this, cx| {
                this.runtime_mut(&id).buckets = match result {
                    Ok(buckets) => Loadable::Ready(buckets),
                    Err(error) => Loadable::Failed(error),
                };
                cx.notify();
            });
        })
        .detach();
    }

    /// List a connection's buckets unless that already happened or is under way.
    pub fn ensure_buckets(&mut self, connection_id: &str, cx: &mut Context<Self>) {
        if matches!(self.runtime_mut(connection_id).buckets, Loadable::Idle) {
            self.load_buckets(connection_id, cx);
        }
    }

    /// Check keys against the provider, without saving anything.
    pub fn verify(
        &self,
        connection: &Connection,
        keys: Credentials,
        cx: &mut Context<Self>,
    ) -> Task<Result<(), Error>> {
        let probe_bucket = connection.pinned_buckets.first().cloned();
        let session = Session::new(connection, keys);
        cx.background_spawn(async move {
            let session = session?;
            bucky_core::spawn(async move {
                match session.verify(None).await {
                    // Keys scoped to a bucket may not list buckets; try the bucket.
                    Err(e) if e.kind() == ErrorKind::AccessDenied && probe_bucket.is_some() => {
                        session.verify(probe_bucket.as_deref()).await
                    }
                    other => other,
                }
            })
            .await
            .unwrap_or_else(|e| Err(Error::new(ErrorKind::Service, e.to_string())))
        })
    }

    /// Save a connection and, when given, its keys. Keys go to the keyring,
    /// or to `credentials.toml` when `store` says so.
    pub fn save_connection(
        &mut self,
        connection: Connection,
        keys: Option<(Credentials, KeyStore)>,
        cx: &mut Context<Self>,
    ) -> Task<Result<(), Error>> {
        let id = connection.id.clone();
        let url = credentials::keyring_url(&id);
        let plaintext = PlaintextStore::new(&self.paths);
        let (keyring_write, keyring_delete) = match &keys {
            Some((keys, KeyStore::Keyring)) => {
                let label = keyring::label(&connection.name);
                (Some(keyring::write(&url, label, &keys.access_key_id, keys.keyring_secret(), cx)), None)
            }
            Some((_, KeyStore::File)) => (None, Some(keyring::delete(&url, cx))),
            None => (None, None),
        };
        cx.spawn(async move |this, cx| {
            if let Some(write) = keyring_write {
                write.await.map_err(|e| {
                    eprintln!("bucky: keyring write failed: {e:#}");
                    Error::new(
                        ErrorKind::Local,
                        "The keys couldn't be saved in the system keyring. Unlock or install one \
                         (KWallet, GNOME Keyring), or save them in a file instead.",
                    )
                })?;
                let _ = plaintext.delete(&id);
            }
            if let Some((keys, KeyStore::File)) = &keys {
                plaintext.store(&id, keys).map_err(|e| Error::local("Could not write credentials.toml", &e))?;
            }
            if let Some(delete) = keyring_delete {
                let _ = delete.await;
            }
            this.update(cx, |this, cx| {
                let existed = this.config.connection(&id).is_some();
                this.config.upsert(connection);
                this.save_config();
                // Rebuild the session from the new settings on next use.
                let runtime = this.runtime_mut(&id);
                runtime.session = None;
                runtime.key_problem = None;
                runtime.buckets = Loadable::Idle;
                this.load_buckets(&id, cx);
                if existed {
                    cx.emit(AppEvent::ConnectionChanged(id.clone()));
                }
                cx.notify();
            })
            .map_err(|_| Error::cancelled())
        })
    }

    pub fn remove_connection(&mut self, connection_id: &str, cx: &mut Context<Self>) {
        if self.config.remove(connection_id).is_none() {
            return;
        }
        self.save_config();
        self.runtimes.remove(connection_id);
        let _ = PlaintextStore::new(&self.paths).delete(connection_id);
        keyring::delete(&credentials::keyring_url(connection_id), cx).detach();
        cx.emit(AppEvent::ConnectionRemoved(connection_id.to_owned()));
        cx.notify();
    }

    pub fn pin_bucket(&mut self, connection_id: &str, bucket: String, cx: &mut Context<Self>) {
        if let Some(connection) = self.config.connection_mut(connection_id)
            && !connection.pinned_buckets.contains(&bucket)
        {
            connection.pinned_buckets.push(bucket);
            connection.pinned_buckets.sort();
            self.save_config();
            cx.notify();
        }
    }

    pub fn unpin_bucket(&mut self, connection_id: &str, bucket: &str, cx: &mut Context<Self>) {
        if let Some(connection) = self.config.connection_mut(connection_id) {
            connection.pinned_buckets.retain(|b| b != bucket);
            self.save_config();
            cx.notify();
        }
    }

    /// Run `op` with the connection's session on the I/O runtime.
    pub fn with_session<T: Send + 'static, Fut>(
        &mut self,
        connection_id: &str,
        op: impl FnOnce(Arc<Session>) -> Fut + Send + 'static,
        cx: &mut Context<Self>,
    ) -> Task<Result<T, Error>>
    where
        Fut: Future<Output = Result<T, Error>> + Send + 'static,
    {
        let session = self.session(connection_id, cx);
        cx.background_spawn(async move {
            let session = session.await?;
            bucky_core::spawn(op(session)).await.unwrap_or_else(|e| Err(Error::new(ErrorKind::Service, e.to_string())))
        })
    }

    /// Create a bucket, then list the connection's buckets again.
    pub fn create_bucket(
        &mut self,
        connection_id: &str,
        name: String,
        cx: &mut Context<Self>,
    ) -> Task<Result<(), Error>> {
        let created =
            self.with_session(connection_id, move |session| async move { session.create_bucket(&name).await }, cx);
        let id = connection_id.to_owned();
        cx.spawn(async move |this, cx| {
            created.await?;
            this.update(cx, |this, cx| this.load_buckets(&id, cx)).map_err(|_| Error::cancelled())
        })
    }

    /// Forget a deleted bucket: drop it from the added-by-name list and list again.
    pub fn bucket_deleted(&mut self, connection_id: &str, bucket: &str, cx: &mut Context<Self>) {
        if self.config.connection(connection_id).is_some_and(|c| c.pinned_buckets.iter().any(|b| b == bucket)) {
            self.unpin_bucket(connection_id, bucket, cx);
        }
        self.load_buckets(connection_id, cx);
    }

    /// The keys a connection uses now, for the edit form.
    pub fn saved_keys(&self, connection_id: &str) -> Option<Credentials> {
        self.runtimes.get(connection_id)?.session.as_ref().map(|s| s.credentials().clone())
    }
}
