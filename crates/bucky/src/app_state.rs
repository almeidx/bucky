//! Application-wide state: saved connections, their live sessions and bucket
//! lists, and the objects picked with Copy. One entity, reachable from every
//! view through [`AppState::global`].

use std::collections::HashMap;
use std::sync::Arc;

use bucky_core::bucket_list::BucketList;
use bucky_core::config::{Config, ConfigFile, Connection, NotSaved};
use bucky_core::credentials::{Credentials, PlaintextStore};
use bucky_core::error::{Error, ErrorKind};
use bucky_core::paths::AppPaths;
use bucky_core::session::Session;
use bucky_core::transfers::RemoteItem;
use futures::FutureExt;
use futures::StreamExt;
use futures::channel::mpsc;
use futures::future::Shared;
use gpui_kit::{App, AppContext, Context, Entity, EventEmitter, Global, Subscription, Task};

use crate::keyring;

/// Where a connection's keys live.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum KeyStore {
    Keyring,
    /// `credentials.toml`, chosen when no keyring is available.
    File,
}

/// Why a connection could not be saved.
pub enum SaveError {
    /// The system keyring refused the keys; a file may still take them.
    Keyring(Error),
    Other(Error),
}

/// A connection's session, loading or loaded; every caller shares one.
pub type SessionTask = Shared<Task<Result<Arc<Session>, Error>>>;

/// [`AppState::session`] for views outside the app state.
pub fn session(connection_id: &str, cx: &mut App) -> SessionTask {
    AppState::global(cx).update(cx, |app, cx| app.session(connection_id, cx))
}

/// [`AppState::with_session`] for views outside the app state.
pub fn with_session<T: Send + 'static, Fut>(
    connection_id: &str,
    op: impl FnOnce(Arc<Session>) -> Fut + Send + 'static,
    cx: &mut App,
) -> Task<Result<T, Error>>
where
    Fut: Future<Output = Result<T, Error>> + Send + 'static,
{
    AppState::global(cx).update(cx, |app, cx| app.with_session(connection_id, op, cx))
}

struct ConnectionRuntime {
    /// Tells this runtime from one that replaced it, so a load that finishes
    /// late can't write into its successor.
    generation: u64,
    /// Shared by every caller while it loads and once it is open. One that
    /// fails takes itself out again before anyone sees the error.
    session: Option<SessionTask>,
    buckets: BucketList,
}

#[derive(Debug, Clone)]
pub enum AppEvent {
    /// A connection was edited; views showing it should reload.
    ConnectionChanged(String),
    ConnectionRemoved(String),
}

/// `(connection id, bucket, region)`.
type LearnedRegion = (String, String, String);

/// Objects and folders of one bucket, picked with Copy.
#[derive(Debug, Clone)]
pub struct Copied {
    pub connection_id: String,
    pub bucket: String,
    pub items: Vec<RemoteItem>,
}

pub struct AppState {
    pub paths: AppPaths,
    pub config: Config,
    runtimes: HashMap<String, ConnectionRuntime>,
    generations: u64,
    /// What to tell the user about their settings; each one replaces the last,
    /// and `None` withdraws it. The window takes this and shows them.
    pub settings_notices: Option<mpsc::UnboundedReceiver<Option<String>>>,
    /// Bucky started without the user's settings, so the tabs of the last run
    /// could not be restored. They must not be saved over: they are still good
    /// once the settings are back.
    pub started_without_settings: bool,
    /// What Copy picked last, for Paste in any tab.
    pub clipboard: Option<Copied>,
    region_tx: mpsc::UnboundedSender<LearnedRegion>,
    config_tx: mpsc::UnboundedSender<Config>,
    config_writer: Option<Task<()>>,
    _tasks: (Task<()>, Subscription),
}

struct GlobalAppState(Entity<AppState>);

impl Global for GlobalAppState {}

impl EventEmitter<AppEvent> for AppState {}

impl AppState {
    pub fn init(paths: AppPaths, cx: &mut App) -> Entity<Self> {
        let (config, mut config_file) = ConfigFile::load(&paths);
        let started_without_settings = config_file.started_without();
        let (notice_tx, notice_rx) = mpsc::unbounded();
        let mut notice = config_file.notice();
        let _ = notice_tx.unbounded_send(notice.clone());
        let entity = cx.new(|cx: &mut Context<Self>| {
            let (region_tx, mut region_rx) = mpsc::unbounded::<LearnedRegion>();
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
            let (config_tx, mut config_rx) = mpsc::unbounded::<Config>();
            if config_file.is_import() {
                let _ = config_tx.unbounded_send(config.clone());
            }
            let config_writer = cx.background_spawn(async move {
                while let Some(mut config) = config_rx.next().await {
                    while let Ok(newer) = config_rx.try_recv() {
                        config = newer;
                    }
                    let saved = config_file.save(&config);
                    let now = config_file.notice();
                    // A refusal is told each time, as the last notice may have been closed.
                    if matches!(saved, Err(NotSaved::Refused)) || now != notice {
                        let _ = notice_tx.unbounded_send(now.clone());
                        notice = now;
                    }
                    if let Err(NotSaved::Write(error)) = saved {
                        eprintln!("bucky: could not save settings: {error}");
                    }
                }
            });
            // Let queued settings reach the disk before the app exits.
            let quit = cx.on_app_quit(|this, _| {
                this.config_tx.close_channel();
                this.config_writer.take().unwrap_or_else(|| Task::ready(()))
            });
            Self {
                paths,
                config,
                runtimes: HashMap::new(),
                generations: 0,
                settings_notices: Some(notice_rx),
                started_without_settings,
                clipboard: None,
                region_tx,
                config_tx,
                config_writer: Some(config_writer),
                _tasks: (region_task, quit),
            }
        });
        cx.set_global(GlobalAppState(entity.clone()));
        entity
    }

    pub fn global(cx: &App) -> Entity<Self> {
        cx.global::<GlobalAppState>().0.clone()
    }

    /// Write the settings in the background; the latest call wins.
    pub fn save_config(&self) {
        let _ = self.config_tx.unbounded_send(self.config.clone());
    }

    fn runtime_mut(&mut self, connection_id: &str) -> &mut ConnectionRuntime {
        let generations = &mut self.generations;
        self.runtimes.entry(connection_id.to_owned()).or_insert_with(|| {
            *generations += 1;
            ConnectionRuntime { generation: *generations, session: None, buckets: BucketList::NotListed }
        })
    }

    /// The runtime a load started in, unless it was replaced or removed since.
    fn runtime_of(&mut self, connection_id: &str, generation: u64) -> Option<&mut ConnectionRuntime> {
        self.runtimes.get_mut(connection_id).filter(|r| r.generation == generation)
    }

    /// How far listing a connection's buckets has got; [`Self::bucket_names`] has the names to show.
    pub fn bucket_list(&self, connection_id: &str) -> &BucketList {
        self.runtimes.get(connection_id).map_or(&BucketList::NotListed, |r| &r.buckets)
    }

    /// Bucket names to show for a connection: listed ones plus pinned ones.
    pub fn bucket_names(&self, connection: &Connection) -> Vec<String> {
        let mut names = self.bucket_list(&connection.id).names().to_vec();
        for pinned in &connection.pinned_buckets {
            if !names.contains(pinned) {
                names.push(pinned.clone());
            }
        }
        names.sort();
        names
    }

    /// The keys saved for a connection: `credentials.toml` first, then the
    /// keyring. Saving keys to one store removes them from the other, so only
    /// stale ones could clash.
    pub fn load_keys(
        &self,
        connection: &Connection,
        cx: &mut Context<Self>,
    ) -> Task<Result<Option<Credentials>, Error>> {
        let plaintext = PlaintextStore::new(&self.paths);
        let (id, name) = (connection.id.clone(), connection.name.clone());
        cx.spawn(async move |_, cx| {
            let stored = {
                let id = id.clone();
                bucky_core::spawn(async move { plaintext.load(&id) }).await?
            };
            if stored.is_some() {
                return Ok(stored);
            }
            match cx.update(|cx| keyring::read(&id, &name, cx)).await {
                Ok(found) => Ok(found.and_then(|(user, secret)| Credentials::from_keyring(user, &secret))),
                Err(error) => {
                    Err(Error::new(ErrorKind::Local, format!("The system keyring couldn't be read: {error:#}")))
                }
            }
        })
    }

    /// The live session for a connection, loading its keys first if needed.
    pub fn session(&mut self, connection_id: &str, cx: &mut Context<Self>) -> SessionTask {
        if let Some(session) = self.runtimes.get(connection_id).and_then(|r| r.session.clone()) {
            return session;
        }
        let Some(connection) = self.config.connection(connection_id).cloned() else {
            return Task::ready(Err(Error::invalid("This connection no longer exists"))).shared();
        };
        let keys = self.load_keys(&connection, cx);
        let region_tx = self.region_tx.clone();
        let generation = self.runtime_mut(connection_id).generation;
        let task = cx
            .spawn(async move |this, cx| {
                let id = connection.id.clone();
                let keys = keys.await.and_then(|found| {
                    found.ok_or_else(|| {
                        Error::new(ErrorKind::Credentials, "No access keys are saved for this connection")
                    })
                });
                let result = match keys {
                    Ok(credentials) => {
                        let id = id.clone();
                        bucky_core::spawn(async move {
                            let session =
                                Session::new(&connection, credentials)?.on_region_learned(move |bucket, region| {
                                    let _ =
                                        region_tx.unbounded_send((id.clone(), bucket.to_owned(), region.to_owned()));
                                });
                            Ok(Arc::new(session))
                        })
                        .await
                    }
                    Err(error) => Err(error),
                };
                if result.is_err() {
                    // Try again on next use, with whatever keys are saved by then.
                    let _ = this.update(cx, |this, _| {
                        if let Some(runtime) = this.runtime_of(&id, generation) {
                            runtime.session = None;
                        }
                    });
                }
                result
            })
            .shared();
        self.runtime_mut(connection_id).session = Some(task.clone());
        task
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
        cx.background_spawn(async move { bucky_core::spawn(op(session.await?)).await })
    }

    /// Fetch a connection's bucket list. While it is being fetched already,
    /// it is fetched once more after that.
    pub fn load_buckets(&mut self, connection_id: &str, cx: &mut Context<Self>) {
        if self.runtime_mut(connection_id).buckets.request() {
            self.start_listing(connection_id, cx);
        }
    }

    /// Run the listing that [`BucketList`] said is due.
    fn start_listing(&mut self, connection_id: &str, cx: &mut Context<Self>) {
        let generation = self.runtime_mut(connection_id).generation;
        cx.notify();
        let listed = self.with_session(connection_id, |session| async move { session.list_buckets().await }, cx);
        let id = connection_id.to_owned();
        cx.spawn(async move |this, cx| {
            let result = listed.await;
            let _ = this.update(cx, |this, cx| {
                let Some(runtime) = this.runtime_of(&id, generation) else { return };
                if runtime.buckets.finish(result) {
                    this.start_listing(&id, cx);
                }
                cx.notify();
            });
        })
        .detach();
    }

    /// List a connection's buckets unless that already happened or is under way.
    pub fn ensure_buckets(&mut self, connection_id: &str, cx: &mut Context<Self>) {
        if matches!(self.bucket_list(connection_id), BucketList::NotListed) {
            self.load_buckets(connection_id, cx);
        }
    }

    /// Save a connection and, when given, its keys. Keys go to the keyring,
    /// or to `credentials.toml` when `store` says so; either way the other
    /// store forgets them.
    pub fn save_connection(
        &mut self,
        connection: Connection,
        keys: Option<(Credentials, KeyStore)>,
        cx: &mut Context<Self>,
    ) -> Task<Result<(), SaveError>> {
        let id = connection.id.clone();
        let plaintext = PlaintextStore::new(&self.paths);
        let (keyring_write, keyring_delete) = match &keys {
            Some((keys, KeyStore::Keyring)) => {
                (Some(keyring::write(&id, &connection.name, &keys.access_key_id, keys.keyring_secret(), cx)), None)
            }
            Some((_, KeyStore::File)) => (None, Some(keyring::delete(&id, cx))),
            None => (None, None),
        };
        cx.spawn(async move |this, cx| {
            if let Some(write) = keyring_write {
                write.await.map_err(|e| {
                    eprintln!("bucky: keyring write failed: {e:#}");
                    SaveError::Keyring(Error::new(
                        ErrorKind::Local,
                        "The keys couldn't be saved in the system keyring. Unlock or install one \
                         (KWallet, GNOME Keyring), or save them in a file instead.",
                    ))
                })?;
            }
            if let Some((keys, store)) = keys {
                let id = id.clone();
                bucky_core::spawn(async move {
                    match store {
                        KeyStore::Keyring => plaintext.delete(&id),
                        KeyStore::File => plaintext.store(&id, &keys),
                    }
                })
                .await
                .map_err(SaveError::Other)?;
            }
            if let Some(delete) = keyring_delete
                && let Err(error) = delete.await
            {
                // Harmless for this connection, which now reads its keys from the file.
                eprintln!("bucky: could not remove the keys from the keyring: {error:#}");
            }
            this.update(cx, |this, cx| {
                let existed = this.config.connection(&id).is_some();
                this.config.upsert(connection);
                this.save_config();
                this.runtimes.remove(&id);
                this.load_buckets(&id, cx);
                if existed {
                    cx.emit(AppEvent::ConnectionChanged(id.clone()));
                }
                cx.notify();
            })
            .map_err(|_| SaveError::Other(Error::cancelled()))
        })
    }

    pub fn remove_connection(&mut self, connection_id: &str, cx: &mut Context<Self>) {
        if self.config.remove(connection_id).is_none() {
            return;
        }
        self.save_config();
        self.runtimes.remove(connection_id);
        if self.clipboard.as_ref().is_some_and(|copied| copied.connection_id == connection_id) {
            self.clipboard = None;
        }
        let plaintext = PlaintextStore::new(&self.paths);
        let id = connection_id.to_owned();
        let file_delete = bucky_core::spawn(async move { plaintext.delete(&id) });
        let keyring_delete = keyring::delete(connection_id, cx);
        cx.background_spawn(async move {
            if let Err(error) = file_delete.await {
                eprintln!("bucky: could not remove the keys from credentials.toml: {error}");
            }
            if let Err(error) = keyring_delete.await {
                eprintln!("bucky: could not remove the keys from the keyring: {error:#}");
            }
        })
        .detach();
        cx.emit(AppEvent::ConnectionRemoved(connection_id.to_owned()));
        cx.notify();
    }

    pub fn pin_bucket(&mut self, connection_id: &str, bucket: String, cx: &mut Context<Self>) {
        if self.config.connection_mut(connection_id).is_some_and(|c| c.pin(bucket)) {
            self.save_config();
            cx.notify();
        }
    }

    pub fn unpin_bucket(&mut self, connection_id: &str, bucket: &str, cx: &mut Context<Self>) {
        if self.config.connection_mut(connection_id).is_some_and(|c| c.unpin(bucket)) {
            self.save_config();
            cx.notify();
        }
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

    /// Forget a deleted bucket: drop it from both lists and list again.
    pub fn bucket_deleted(&mut self, connection_id: &str, bucket: &str, cx: &mut Context<Self>) {
        self.unpin_bucket(connection_id, bucket, cx);
        self.runtime_mut(connection_id).buckets.forget(bucket);
        self.load_buckets(connection_id, cx);
        cx.notify();
    }
}
