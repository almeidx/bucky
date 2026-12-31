//! Long-running work the user starts and watches: uploads, downloads,
//! deletes, renames, moves and copies. Each is a [`Job`] with live counters
//! the UI samples; uploads, downloads and copies between connections share
//! one limit on files in flight.

use std::collections::HashSet;
use std::path::{Component, Path, PathBuf};
use std::pin::Pin;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering::Relaxed};
use std::sync::{Arc, Mutex};
use std::task::{Context, Poll};
use std::time::{Duration, Instant};

use aws_sdk_s3::primitives::{ByteStream, Length};
use aws_smithy_types::body::SdkBody;
use bytes::{Bytes, BytesMut};
use http_body::{Body, Frame, SizeHint};
use tokio::io::AsyncWriteExt;
use tokio::sync::{OwnedSemaphorePermit, Semaphore};
use tokio::task::JoinSet;
use tokio_util::sync::CancellationToken;

use crate::drag_out::{self, DragState, Folders};
use crate::error::{Error, ErrorKind, Result};
use crate::listing::{copy_name, is_placeholder, key_label, parent_prefix, split_extension};
use crate::session::{DELETE_BATCH, ObjectMetadata, Session};

/// Files up to this size go up in one request.
const SINGLE_PUT_LIMIT: u64 = 32 * 1024 * 1024;
const MIN_PART_SIZE: u64 = 16 * 1024 * 1024;
/// S3 allows 10,000 parts; stay under with room to spare.
const MAX_PARTS: u64 = 9_000;
/// Parts of one file uploaded at once.
const PART_CONCURRENCY: usize = 4;
/// Server-side copies in flight in one move or copy. They move no bytes
/// through this machine, so they don't take the shared transfer slots.
const COPY_CONCURRENCY: usize = 8;
const READ_BUFFER: usize = 128 * 1024;
const WRITE_BUFFER: usize = 256 * 1024;
/// Failures kept per job for display; the count stays exact.
const KEPT_FAILURES: usize = 100;
/// Finished jobs kept in the list.
const KEPT_FINISHED: usize = 100;

pub type JobId = u64;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum JobKind {
    Upload,
    Download,
    Delete,
    Rename,
    /// Move objects and folders into another folder of the same bucket.
    Move,
    /// Copy objects and folders into a folder of any bucket, on any
    /// connection. The originals stay.
    Copy,
    /// Empty a bucket, then delete it.
    DeleteBucket,
    /// Download to a private cache, then hand the file to another application.
    Open,
    /// Download to a private cache, for dragging the files to another application.
    DragOut,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum JobStatus {
    Running,
    Done,
    /// Finished, but some items failed; the count is in `items_failed`.
    Partial,
    Failed(String),
    Cancelled,
}

impl JobStatus {
    pub fn is_finished(&self) -> bool {
        !matches!(self, Self::Running)
    }
}

/// Where a job wrote, so views showing that place can refresh when it ends.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct JobScope {
    pub connection_id: String,
    pub bucket: String,
    /// Folders whose own listing the job changed.
    pub prefixes: Vec<String>,
    /// Folders the job changed everything inside of (deleted, moved away,
    /// moved in or copied in).
    pub trees: Vec<String>,
}

impl JobScope {
    fn new(
        session: &Session,
        bucket: &str,
        prefixes: impl IntoIterator<Item = String>,
        trees: impl IntoIterator<Item = String>,
    ) -> Self {
        fn unique(items: impl IntoIterator<Item = String>) -> Vec<String> {
            let mut unique = Vec::new();
            for item in items {
                if !unique.contains(&item) {
                    unique.push(item);
                }
            }
            unique
        }
        Self {
            connection_id: session.connection_id().to_owned(),
            bucket: bucket.to_owned(),
            prefixes: unique(prefixes),
            trees: unique(trees),
        }
    }

    /// Whether a listing of `prefix` (with everything below it when
    /// `recursive`) in this bucket shows what the job changed.
    pub fn touches(&self, connection_id: &str, bucket: &str, prefix: &str, recursive: bool) -> bool {
        let listed = |changed: &String| if recursive { changed.starts_with(prefix) } else { changed == prefix };
        let inside = |tree: &String| prefix.starts_with(tree.as_str()) || (recursive && tree.starts_with(prefix));
        self.connection_id == connection_id
            && self.bucket == bucket
            && (self.prefixes.iter().any(listed) || self.trees.iter().any(inside))
    }
}

/// What to act on, as it was listed: an object, or a folder with everything
/// in it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RemoteItem {
    pub key: String,
    /// 0 for a folder, however much is in it.
    pub size: u64,
}

impl RemoteItem {
    /// Whether this is a folder, by the rule listings go by: an object can
    /// have a key ending in `/` and contents too. That one is listed as a
    /// file, and stands for nothing but itself.
    pub fn is_folder(&self) -> bool {
        is_placeholder(&self.key, self.size)
    }

    /// Whether the item sits directly in `folder`.
    pub fn is_in(&self, folder: &str) -> bool {
        parent_prefix(&self.key) == folder
    }

    /// Whether `key` is this folder or lies inside it.
    pub fn contains(&self, key: &str) -> bool {
        self.is_folder() && key.starts_with(&self.key)
    }

    /// The key this item gets when renamed to `name` in its folder; a `/` in
    /// `name` puts it in a subfolder.
    pub fn renamed(&self, name: &str) -> String {
        self.key_in(parent_prefix(&self.key), name.trim_end_matches('/'))
    }

    /// The key this item gets when moved or copied into the folder `dest`.
    fn moved_into(&self, dest: &str) -> String {
        self.key_in(dest, key_label(&self.key))
    }

    fn key_in(&self, folder: &str, name: &str) -> String {
        let suffix = if self.is_folder() { "/" } else { "" };
        format!("{folder}{name}{suffix}")
    }

    /// The folder itself, for a folder.
    fn tree(&self) -> Option<String> {
        self.is_folder().then(|| self.key.clone())
    }
}

/// What a copy takes: objects and folders of one bucket.
pub struct CopySource {
    pub session: Arc<Session>,
    pub bucket: String,
    pub items: Vec<RemoteItem>,
}

struct Job {
    id: JobId,
    kind: JobKind,
    title: String,
    scope: JobScope,
    status: Mutex<JobStatus>,
    bytes_done: AtomicU64,
    bytes_total: AtomicU64,
    items_done: AtomicU64,
    /// 0 while still being counted.
    items_total: AtomicU64,
    items_failed: AtomicU64,
    failures: Mutex<Vec<(String, String)>>,
    cancel: CancellationToken,
    started: Instant,
    finished: Mutex<Option<Instant>>,
    /// The downloaded file, or the folder several downloads went into; set
    /// once the files are known, before they arrive.
    output_path: Mutex<Option<PathBuf>>,
    /// Left off the list: a drag-out download, until its drag leaves the window.
    hidden: AtomicBool,
}

impl Job {
    fn fail_item(&self, item: &str, error: &Error) {
        self.items_failed.fetch_add(1, Relaxed);
        let mut failures = self.failures.lock().unwrap();
        if failures.len() < KEPT_FAILURES {
            failures.push((item.to_owned(), error.message().to_owned()));
        }
    }

    fn check_cancelled(&self) -> Result<()> {
        if self.cancel.is_cancelled() { Err(Error::cancelled()) } else { Ok(()) }
    }

    /// `work`, or a cancellation error as soon as the job is cancelled.
    async fn until_cancelled<T>(&self, work: impl Future<Output = Result<T>>) -> Result<T> {
        tokio::select! {
            result = work => result,
            () = self.cancel.cancelled() => Err(Error::cancelled()),
        }
    }

    /// A permit from `gate`, unless the job is cancelled first.
    async fn permit(&self, gate: &Arc<Semaphore>) -> Result<OwnedSemaphorePermit> {
        self.until_cancelled(async { Ok(gate.clone().acquire_owned().await.expect("semaphore is never closed")) }).await
    }
}

/// A point-in-time copy of a job, for drawing.
#[derive(Debug, Clone)]
pub struct JobSnapshot {
    pub id: JobId,
    pub kind: JobKind,
    pub title: String,
    pub scope: JobScope,
    pub status: JobStatus,
    pub bytes_done: u64,
    pub bytes_total: u64,
    pub items_done: u64,
    pub items_total: u64,
    pub items_failed: u64,
    pub failures: Vec<(String, String)>,
    pub elapsed: Duration,
    pub output_path: Option<PathBuf>,
}

impl JobSnapshot {
    /// 0.0–1.0, by bytes when known, else by items; `None` while uncounted.
    pub fn fraction(&self) -> Option<f32> {
        if self.bytes_total > 0 {
            Some((self.bytes_done as f64 / self.bytes_total as f64).min(1.0) as f32)
        } else if self.items_total > 0 {
            Some((self.items_done as f64 / self.items_total as f64).min(1.0) as f32)
        } else {
            None
        }
    }
}

pub struct Transfers {
    jobs: Mutex<Vec<Arc<Job>>>,
    next_id: AtomicU64,
    /// Files in flight across all jobs.
    slots: Arc<Semaphore>,
    /// Jobs that finished since the last [`Transfers::take_finished`].
    finished: Mutex<Vec<JobId>>,
    /// What drag-out jobs downloaded and may hand to other applications.
    drag_folders: Folders,
}

impl Transfers {
    pub fn new(parallel_files: usize) -> Arc<Self> {
        Arc::new(Self {
            jobs: Mutex::new(Vec::new()),
            next_id: AtomicU64::new(1),
            slots: Arc::new(Semaphore::new(parallel_files.clamp(1, 32))),
            finished: Mutex::new(Vec::new()),
            drag_folders: Folders::default(),
        })
    }

    /// The jobs on the list.
    pub fn snapshots(&self) -> Vec<JobSnapshot> {
        self.jobs.lock().unwrap().iter().filter(|job| !job.hidden.load(Relaxed)).map(|job| snapshot(job)).collect()
    }

    /// Job `id`, when it is on the list.
    pub fn snapshot(&self, id: JobId) -> Option<JobSnapshot> {
        let jobs = self.jobs.lock().unwrap();
        jobs.iter().find(|j| j.id == id && !j.hidden.load(Relaxed)).map(|job| snapshot(job))
    }

    pub fn has_running(&self) -> bool {
        self.jobs.lock().unwrap().iter().any(|j| !j.status.lock().unwrap().is_finished())
    }

    /// Ids of jobs that finished since the last call.
    pub fn take_finished(&self) -> Vec<JobId> {
        std::mem::take(&mut *self.finished.lock().unwrap())
    }

    pub fn cancel(&self, id: JobId) {
        if let Some(job) = self.jobs.lock().unwrap().iter().find(|j| j.id == id) {
            job.cancel.cancel();
        }
    }

    pub fn cancel_all(&self) {
        for job in self.jobs.lock().unwrap().iter() {
            job.cancel.cancel();
        }
    }

    /// Forget finished jobs.
    pub fn clear_finished(&self) {
        self.jobs.lock().unwrap().retain(|j| !j.status.lock().unwrap().is_finished());
    }

    pub fn dismiss(&self, id: JobId) {
        self.jobs.lock().unwrap().retain(|j| j.id != id || !j.status.lock().unwrap().is_finished());
    }

    /// Put a drag-out job on the list.
    pub fn reveal(&self, id: JobId) {
        if let Some(job) = self.jobs.lock().unwrap().iter().find(|j| j.id == id) {
            job.hidden.store(false, Relaxed);
        }
    }

    /// What the drag-out job `id` has to offer.
    pub fn drag_state(&self, id: JobId) -> DragState {
        // Read before the folder, so that a job ending in between is seen complete rather than gone.
        let jobs = self.jobs.lock().unwrap();
        let running = jobs.iter().any(|j| j.id == id && !j.status.lock().unwrap().is_finished());
        match self.drag_folders.ready(id) {
            Some(items) => DragState::Ready(items),
            None if running => DragState::Downloading,
            None => DragState::Gone,
        }
    }

    /// Delete what the drag-out job `id` downloaded, stopping it first if it
    /// still runs. A job that was never on the list is forgotten.
    pub fn discard(&self, id: JobId) {
        {
            let mut jobs = self.jobs.lock().unwrap();
            if let Some(at) = jobs.iter().position(|j| j.id == id) {
                jobs[at].cancel.cancel();
                if jobs[at].hidden.load(Relaxed) {
                    jobs.remove(at);
                }
            }
        }
        // Jobs end under this lock. One that has ended left a complete folder
        // to delete here; one that has not sees the cancellation and gives
        // its folder up itself.
        let _ending = self.finished.lock().unwrap();
        if let Some(dir) = self.drag_folders.discard(id) {
            remove_dir(dir);
        }
    }

    fn start<F, Fut>(self: &Arc<Self>, kind: JobKind, title: String, scope: JobScope, work: F) -> JobId
    where
        F: FnOnce(Arc<Job>, Arc<Semaphore>) -> Fut + Send + 'static,
        Fut: Future<Output = Result<()>> + Send + 'static,
    {
        let job = Arc::new(Job {
            id: self.next_id.fetch_add(1, Relaxed),
            kind,
            title,
            scope,
            status: Mutex::new(JobStatus::Running),
            bytes_done: AtomicU64::new(0),
            bytes_total: AtomicU64::new(0),
            items_done: AtomicU64::new(0),
            items_total: AtomicU64::new(0),
            items_failed: AtomicU64::new(0),
            failures: Mutex::new(Vec::new()),
            cancel: CancellationToken::new(),
            started: Instant::now(),
            finished: Mutex::new(None),
            output_path: Mutex::new(None),
            hidden: AtomicBool::new(kind == JobKind::DragOut),
        });
        let id = job.id;
        {
            let mut jobs = self.jobs.lock().unwrap();
            jobs.push(job.clone());
            let finished = jobs.iter().filter(|j| j.status.lock().unwrap().is_finished()).count();
            if finished > KEPT_FINISHED {
                let mut excess = finished - KEPT_FINISHED;
                jobs.retain(|j| {
                    if excess > 0 && j.status.lock().unwrap().is_finished() {
                        excess -= 1;
                        false
                    } else {
                        true
                    }
                });
            }
        }
        let this = Arc::clone(self);
        crate::runtime().spawn(async move {
            let result = work(job.clone(), this.slots.clone()).await;
            let status = match result {
                Err(e) if e.is_cancelled() || job.cancel.is_cancelled() => JobStatus::Cancelled,
                Err(e) => JobStatus::Failed(e.message().to_owned()),
                Ok(()) if job.items_failed.load(Relaxed) > 0 => {
                    if job.items_failed.load(Relaxed) >= job.items_total.load(Relaxed).max(1) {
                        let first = job.failures.lock().unwrap().first().map(|(_, m)| m.clone());
                        JobStatus::Failed(first.unwrap_or_else(|| "Failed".to_owned()))
                    } else {
                        JobStatus::Partial
                    }
                }
                Ok(()) => JobStatus::Done,
            };
            *job.finished.lock().unwrap() = Some(Instant::now());
            // Publish under the `finished` lock: whoever sees the final status
            // and then calls `take_finished` also gets this id.
            let mut finished = this.finished.lock().unwrap();
            // A drag-out folder outlives its job only complete, and only if
            // nobody discarded it meanwhile.
            let complete = status == JobStatus::Done && !job.cancel.is_cancelled();
            if let Some(dir) = this.drag_folders.end(job.id, complete) {
                remove_dir(dir);
            }
            *job.status.lock().unwrap() = status;
            finished.push(job.id);
        });
        id
    }

    /// Upload local files and folders into `prefix`. A dropped folder keeps
    /// its name and structure: `photos/2024/a.jpg` lands at
    /// `prefix/photos/2024/a.jpg`.
    pub fn upload(
        self: &Arc<Self>,
        session: Arc<Session>,
        bucket: String,
        prefix: String,
        sources: Vec<PathBuf>,
    ) -> JobId {
        let first = sources.first().map(|p| file_label(p)).unwrap_or_default();
        let title = title("Upload", sources.len(), &first);
        // A dropped folder may merge into one already there. A file's entry here names no folder.
        let dropped = sources.iter().map(|p| format!("{prefix}{}/", file_label(p))).collect::<Vec<_>>();
        let scope = JobScope::new(&session, &bucket, [prefix.clone()], dropped);
        self.start(JobKind::Upload, title, scope, move |job, slots| async move {
            let files = tokio::task::spawn_blocking(move || collect_uploads(&sources, &prefix)).await??;
            job.items_total.store(files.len() as u64, Relaxed);
            job.bytes_total.store(files.iter().map(|f| f.size).sum(), Relaxed);
            run_each(
                &job,
                slots,
                files,
                |file| file.path.display().to_string(),
                |file| {
                    let (session, job, bucket) = (session.clone(), job.clone(), bucket.clone());
                    async move { upload_file(&session, &job, &bucket, &file).await }
                },
            )
            .await
        })
    }

    /// Download objects and folders into `dest_dir`. Names that already
    /// exist there get a ` (1)` suffix rather than being overwritten.
    pub fn download(
        self: &Arc<Self>,
        session: Arc<Session>,
        bucket: String,
        items: Vec<RemoteItem>,
        dest_dir: PathBuf,
    ) -> JobId {
        let title = title("Download", items.len(), items.first().map_or("", |i| key_label(&i.key)));
        let scope = JobScope::new(&session, &bucket, [], []);
        self.start(JobKind::Download, title, scope, move |job, slots| {
            download_items(session, job, slots, bucket, items, dest_dir)
        })
    }

    /// Download one object to a private folder; the snapshot's
    /// `output_path` names the file once the job is done.
    pub fn open(
        self: &Arc<Self>,
        session: Arc<Session>,
        bucket: String,
        item: RemoteItem,
        cache_dir: PathBuf,
    ) -> JobId {
        let title = format!("Open {}", key_label(&item.key));
        let scope = JobScope::new(&session, &bucket, [], []);
        self.start(JobKind::Open, title, scope, move |job, slots| async move {
            let dir = cache_dir.join(job.id.to_string());
            crate::paths::create_private_dir(&dir).map_err(|e| Error::io("create", &dir, &e))?;
            download_items(session, job, slots, bucket, vec![item], dir).await
        })
    }

    /// Download objects and folders into a private folder of their own, for
    /// dragging to another application: [`Transfers::drag_state`] names them
    /// once every file has arrived, until [`Transfers::discard`]. The job
    /// stays off the list until [`Transfers::reveal`], so that a drag which
    /// never leaves the window shows nothing.
    pub fn drag_out(
        self: &Arc<Self>,
        session: Arc<Session>,
        bucket: String,
        items: Vec<RemoteItem>,
        cache_dir: PathBuf,
    ) -> JobId {
        let title = title("Drag out", items.len(), items.first().map_or("", |i| key_label(&i.key)));
        let scope = JobScope::new(&session, &bucket, [], []);
        let this = Arc::clone(self);
        self.start(JobKind::DragOut, title, scope, move |job, slots| async move {
            let dir = cache_dir.join(job.id.to_string());
            crate::paths::create_private_dir(&dir).map_err(|e| Error::io("create", &dir, &e))?;
            this.drag_folders.begin(job.id, dir.clone());
            let (roots, files) = plan_downloads(&session, &job, &bucket, &items, &dir, drag_out::check_size).await?;
            let folders = items.iter().map(RemoteItem::is_folder);
            this.drag_folders.set_items(job.id, roots.into_iter().zip(folders).collect());
            fetch_files(session, job, slots, bucket, files).await
        })
    }

    /// Delete objects, and folders with everything in them.
    pub fn delete(self: &Arc<Self>, session: Arc<Session>, bucket: String, items: Vec<RemoteItem>) -> JobId {
        let title = title("Delete", items.len(), items.first().map_or("", |i| key_label(&i.key)));
        let parents = items.iter().map(|i| parent_prefix(&i.key).to_owned());
        let scope = JobScope::new(&session, &bucket, parents, items.iter().filter_map(RemoteItem::tree));
        self.start(JobKind::Delete, title, scope, move |job, _slots| async move {
            let mut keys = Vec::new();
            for item in items {
                if item.is_folder() {
                    keys.extend(keys_below(&session, &job, &bucket, &item.key).await?.into_iter().map(|(key, _)| key));
                } else {
                    keys.push(item.key);
                }
            }
            job.items_total.store(keys.len() as u64, Relaxed);
            delete_keys(&session, &job, &bucket, &keys).await
        })
    }

    /// Rename an object or folder to `name` in its folder (a `/` in `name`
    /// puts it in a subfolder): copy, then delete the original. A folder's
    /// originals are only deleted when every copy succeeded, so a failure
    /// never loses data.
    pub fn rename(self: &Arc<Self>, session: Arc<Session>, bucket: String, from: RemoteItem, name: String) -> JobId {
        let to = RemoteItem { key: from.renamed(&name), size: from.size };
        let title = format!("Rename {} to {}", key_label(&from.key), key_label(&to.key));
        let parents = [parent_prefix(&from.key).to_owned(), parent_prefix(&to.key).to_owned()];
        // A name with `/` may create folders in between; the first one holds them all.
        let created = name.split_once('/').map(|(top, _)| format!("{}{top}/", parent_prefix(&from.key)));
        let scope = JobScope::new(&session, &bucket, parents, from.tree().into_iter().chain(to.tree()).chain(created));
        self.start(JobKind::Rename, title, scope, move |job, _slots| async move {
            move_one(&session, &job, &bucket, &from, &to.key).await
        })
    }

    /// Move objects and folders into the folder `dest` (`""` for the bucket's
    /// top level), keeping their names. Items already there are skipped.
    pub fn move_items(
        self: &Arc<Self>,
        session: Arc<Session>,
        bucket: String,
        items: Vec<RemoteItem>,
        dest: String,
    ) -> JobId {
        let into = if dest.is_empty() { bucket.as_str() } else { key_label(&dest) };
        let title =
            format!("{} to {into}", title("Move", items.len(), items.first().map_or("", |i| key_label(&i.key))));
        let parents = items.iter().map(|i| parent_prefix(&i.key).to_owned());
        let trees = items.iter().filter(|i| i.is_folder()).flat_map(|i| [i.key.clone(), i.moved_into(&dest)]);
        let scope = JobScope::new(&session, &bucket, std::iter::once(dest.clone()).chain(parents), trees);
        self.start(JobKind::Move, title, scope, move |job, _slots| async move {
            for from in &items {
                job.check_cancelled()?;
                if from.is_in(&dest) {
                    continue;
                }
                let (failed_before, total_before) = (job.items_failed.load(Relaxed), job.items_total.load(Relaxed));
                match move_one(&session, &job, &bucket, from, &from.moved_into(&dest)).await {
                    Ok(()) => {}
                    Err(e) if e.is_cancelled() => return Err(e),
                    // A folder whose objects failed already counted them.
                    Err(_) if job.items_failed.load(Relaxed) > failed_before => {}
                    Err(e) => {
                        // Refused before its objects were counted: it still counts as one.
                        if job.items_total.load(Relaxed) == total_before {
                            job.items_total.fetch_add(1, Relaxed);
                        }
                        job.fail_item(key_label(&from.key), &e);
                    }
                }
            }
            Ok(())
        })
    }

    /// Copy objects and folders into `folder` of `bucket` on `dest` (`""`
    /// for the bucket's top level), keeping their names and everything below
    /// a folder. The originals stay. Within one connection the provider makes
    /// the copies, across buckets too; between connections the objects pass
    /// through this machine. An item already in `folder` is duplicated under
    /// a "(copy)" name. A name `folder` already has is refused, unless
    /// `replace` allows overwriting objects and merging into folders.
    pub fn copy_items(
        self: &Arc<Self>,
        source: CopySource,
        dest: Arc<Session>,
        bucket: String,
        folder: String,
        replace: bool,
    ) -> JobId {
        let CopySource { session, bucket: source_bucket, items } = source;
        let into = if folder.is_empty() { bucket.as_str() } else { key_label(&folder) };
        let title =
            format!("{} to {into}", title("Copy", items.len(), items.first().map_or("", |i| key_label(&i.key))));
        let route = Arc::new(CopyRoute { source: session, source_bucket, dest, bucket });
        // A copied folder may merge into one already there. A duplicate's name is new.
        let merged =
            items.iter().filter(|i| i.is_folder() && !route.duplicates(i, &folder)).map(|i| i.moved_into(&folder));
        let scope = JobScope::new(&route.dest, &route.bucket, [folder.clone()], merged);
        self.start(JobKind::Copy, title, scope, move |job, slots| async move {
            let (files, refused) = plan_copy(&job, &route, &items, &folder, replace).await?;
            job.items_total.store(files.len() as u64 + refused, Relaxed);
            job.bytes_total.store(files.iter().map(|f| f.size).sum(), Relaxed);
            let gate = if route.server_side() { Arc::new(Semaphore::new(COPY_CONCURRENCY)) } else { slots };
            run_each(
                &job,
                gate,
                files,
                |file| file.from.clone(),
                |file| {
                    let (route, job) = (route.clone(), job.clone());
                    async move { copy_file(&route, &job, &file).await }
                },
            )
            .await
        })
    }

    /// Delete everything in a bucket, then the bucket. When any object can't
    /// be deleted, the bucket is kept.
    pub fn delete_bucket(self: &Arc<Self>, session: Arc<Session>, bucket: String) -> JobId {
        let title = format!("Delete bucket {bucket}");
        let scope = JobScope::new(&session, &bucket, [], [String::new()]);
        self.start(JobKind::DeleteBucket, title, scope, move |job, _slots| async move {
            let keys: Vec<String> =
                keys_below(&session, &job, &bucket, "").await?.into_iter().map(|(key, _)| key).collect();
            job.items_total.store(keys.len() as u64 + 1, Relaxed);
            delete_keys(&session, &job, &bucket, &keys).await?;
            if job.items_failed.load(Relaxed) > 0 {
                return Err(Error::new(ErrorKind::Service, "Some objects could not be deleted; the bucket was kept"));
            }
            job.check_cancelled()?;
            session.delete_bucket(&bucket).await?;
            job.items_done.fetch_add(1, Relaxed);
            Ok(())
        })
    }
}

/// "Upload notes.txt", or "Upload 3 items".
fn title(verb: &str, count: usize, first: &str) -> String {
    if count == 1 { format!("{verb} {first}") } else { format!("{verb} {count} items") }
}

/// Run `work` on each item, as many at once as `gate` allows, counting each
/// finished item into the job; a failure is recorded under `name(&item)` and
/// the rest go on. Nothing new starts once the job is cancelled, which ends
/// in a cancellation error.
async fn run_each<T, Fut>(
    job: &Arc<Job>,
    gate: Arc<Semaphore>,
    items: Vec<T>,
    name: impl Fn(&T) -> String,
    mut work: impl FnMut(T) -> Fut,
) -> Result<()>
where
    Fut: Future<Output = Result<()>> + Send + 'static,
{
    let mut tasks = JoinSet::new();
    for item in items {
        let Ok(permit) = job.permit(&gate).await else { break };
        let (name, job, work) = (name(&item), job.clone(), work(item));
        tasks.spawn(async move {
            let result = work.await;
            drop(permit);
            match result {
                Ok(()) => {
                    job.items_done.fetch_add(1, Relaxed);
                }
                Err(e) if e.is_cancelled() => {}
                Err(e) => job.fail_item(&name, &e),
            }
        });
        while tasks.try_join_next().is_some() {}
    }
    while tasks.join_next().await.is_some() {}
    job.check_cancelled()
}

/// Every object at or below `prefix`, with its size.
async fn keys_below(session: &Session, job: &Job, bucket: &str, prefix: &str) -> Result<Vec<(String, u64)>> {
    let mut keys = Vec::new();
    session
        .list_keys(bucket, prefix, |page| {
            job.check_cancelled()?;
            keys.extend(page);
            Ok(())
        })
        .await?;
    Ok(keys)
}

/// Delete `keys`, counting each into the job; keys the provider refuses are
/// recorded as failures.
async fn delete_keys(session: &Session, job: &Job, bucket: &str, keys: &[String]) -> Result<()> {
    for batch in keys.chunks(DELETE_BATCH) {
        job.check_cancelled()?;
        let failures = session.delete_batch(bucket, batch).await?;
        job.items_done.fetch_add(batch.len().saturating_sub(failures.len()) as u64, Relaxed);
        for failure in failures {
            job.fail_item(&failure.key, &Error::new(ErrorKind::Service, failure.message));
        }
    }
    Ok(())
}

/// Copy `from` to `to_key`, then delete the original; for a folder, every
/// object below it, deleting the originals only once all copies succeeded.
/// Adds to the job's counters.
async fn move_one(session: &Arc<Session>, job: &Arc<Job>, bucket: &str, from: &RemoteItem, to_key: &str) -> Result<()> {
    if from.contains(to_key) {
        return Err(Error::invalid("A folder can't be moved into itself"));
    }
    if session.exists(bucket, to_key).await? {
        return Err(Error::invalid(format!("“{}” already exists", key_label(to_key))));
    }
    if !from.is_folder() {
        job.items_total.fetch_add(1, Relaxed);
        job.bytes_total.fetch_add(from.size, Relaxed);
        session.copy(bucket, &from.key, bucket, to_key, from.size).await?;
        job.bytes_done.fetch_add(from.size, Relaxed);
        job.check_cancelled()?;
        let failures = session.delete_batch(bucket, std::slice::from_ref(&from.key)).await?;
        if let Some(failure) = failures.first() {
            return Err(Error::new(
                ErrorKind::Service,
                format!("Copied, but the original could not be deleted: {}", failure.message),
            ));
        }
        job.items_done.fetch_add(1, Relaxed);
        return Ok(());
    }

    let keys = keys_below(session, job, bucket, &from.key).await?;
    job.items_total.fetch_add(keys.len() as u64, Relaxed);
    job.bytes_total.fetch_add(keys.iter().map(|(_, size)| size).sum(), Relaxed);
    let originals: Vec<String> = keys.iter().map(|(key, _)| key.clone()).collect();
    let failed_before = job.items_failed.load(Relaxed);
    run_each(
        job,
        Arc::new(Semaphore::new(COPY_CONCURRENCY)),
        keys,
        |(key, _)| key.clone(),
        |(key, size)| {
            let target = format!("{to_key}{}", &key[from.key.len()..]);
            let (session, job, bucket) = (session.clone(), job.clone(), bucket.to_owned());
            async move {
                session.copy(&bucket, &key, &bucket, &target, size).await?;
                job.bytes_done.fetch_add(size, Relaxed);
                Ok(())
            }
        },
    )
    .await?;
    if job.items_failed.load(Relaxed) > failed_before {
        return Err(Error::new(ErrorKind::Service, "Some objects could not be copied; the originals were kept"));
    }
    for batch in originals.chunks(DELETE_BATCH) {
        let failures = session.delete_batch(bucket, batch).await?;
        if let Some(failure) = failures.first() {
            return Err(Error::new(
                ErrorKind::Service,
                format!("Copied, but some originals could not be deleted: {}", failure.message),
            ));
        }
    }
    Ok(())
}

/// Where a copy reads and where it writes.
struct CopyRoute {
    source: Arc<Session>,
    source_bucket: String,
    dest: Arc<Session>,
    bucket: String,
}

impl CopyRoute {
    /// Whether the provider can make the copies itself, both ends being on
    /// one connection. Otherwise the objects pass through this machine.
    fn server_side(&self) -> bool {
        self.source.connection_id() == self.dest.connection_id()
    }

    fn same_bucket(&self) -> bool {
        self.server_side() && self.source_bucket == self.bucket
    }

    /// Whether `item` already sits in `folder` of the bucket written to, so
    /// that copying it there makes a duplicate beside it.
    fn duplicates(&self, item: &RemoteItem, folder: &str) -> bool {
        self.same_bucket() && item.is_in(folder)
    }
}

/// One object to copy: its key, and the key of the copy.
#[derive(Debug, Clone, PartialEq, Eq)]
struct CopyFile {
    from: String,
    to: String,
    size: u64,
}

/// The objects a copy of `items` into `folder` is made of, and how many
/// items can't be copied; each of those is recorded as one failure.
async fn plan_copy(
    job: &Job,
    route: &CopyRoute,
    items: &[RemoteItem],
    folder: &str,
    replace: bool,
) -> Result<(Vec<CopyFile>, u64)> {
    let mut files = Vec::new();
    // Keys the items planned so far are copied to.
    let mut claimed = HashSet::new();
    let mut refused = 0;
    for item in items {
        job.check_cancelled()?;
        let planned: Result<String> = async {
            let to = copy_target(route, item, folder, replace, &claimed).await?;
            if !item.is_folder() {
                files.push(CopyFile { from: item.key.clone(), to: to.clone(), size: item.size });
                return Ok(to);
            }
            let keys = keys_below(&route.source, job, &route.source_bucket, &item.key).await?;
            if keys.is_empty() {
                return Err(Error::new(ErrorKind::NotFound, "The folder no longer exists"));
            }
            files.extend(keys.into_iter().map(|(key, size)| CopyFile {
                to: format!("{to}{}", &key[item.key.len()..]),
                from: key,
                size,
            }));
            Ok(to)
        }
        .await;
        match planned {
            Ok(to) => {
                claimed.insert(to);
            }
            Err(e) if e.is_cancelled() => return Err(e),
            Err(e) => {
                refused += 1;
                job.fail_item(key_label(&item.key), &e);
            }
        }
    }
    Ok((files, refused))
}

/// The key `item` is copied to in `folder`: its own name there, or a free
/// "(copy)" name when that is where it already is. `claimed` holds the keys
/// other items of the job are copied to.
async fn copy_target(
    route: &CopyRoute,
    item: &RemoteItem,
    folder: &str,
    replace: bool,
    claimed: &HashSet<String>,
) -> Result<String> {
    let name = key_label(&item.key);
    if route.duplicates(item, folder) {
        let mut taken = HashSet::new();
        loop {
            let candidate = copy_name(name, item.is_folder(), &taken);
            let key = item.key_in(folder, &candidate);
            if !claimed.contains(&key) && !route.dest.exists(&route.bucket, &key).await? {
                return Ok(key);
            }
            taken.insert(candidate);
        }
    }
    let to = item.moved_into(folder);
    if route.same_bucket() && item.contains(&to) {
        return Err(Error::invalid("A folder can't be copied into itself"));
    }
    // Merging into a folder the original lies in would overwrite what is still being read.
    if route.same_bucket() && item.is_folder() && item.key.starts_with(&to) {
        return Err(Error::invalid("A folder can't be copied over a folder it is in"));
    }
    if claimed.contains(&to) || (!replace && route.dest.exists(&route.bucket, &to).await?) {
        return Err(Error::invalid(format!("“{name}” already exists")));
    }
    Ok(to)
}

/// Copy one object along `route`, counting its bytes into the job. Between
/// connections it is read from one and uploaded to the other with its headers
/// and custom metadata; tags and grants, which the provider keeps when it
/// copies, don't cross. An object that fits in one part goes up in one
/// request, a larger one part by part, so that no more than two parts are
/// held in memory.
async fn copy_file(route: &CopyRoute, job: &Arc<Job>, file: &CopyFile) -> Result<()> {
    job.check_cancelled()?;
    let (dest, bucket) = (&route.dest, route.bucket.as_str());
    if route.server_side() {
        dest.copy(&route.source_bucket, &file.from, bucket, &file.to, file.size).await?;
        job.bytes_done.fetch_add(file.size, Relaxed);
        return Ok(());
    }
    if is_placeholder(&file.from, file.size) {
        return dest.create_folder(bucket, &file.to).await;
    }
    let (body, metadata) =
        job.until_cancelled(route.source.get_with_metadata(&route.source_bucket, &file.from)).await?;
    let mut reader = PartReader::new(body, file.size);
    let part = part_size(file.size) as usize;
    let first = job.until_cancelled(reader.next(part)).await?;
    if first.len() < part {
        let length = first.len() as u64;
        let body = counted(ByteStream::from(first), job);
        return job.until_cancelled(dest.put(bucket, &file.to, &metadata, body, length)).await;
    }

    let upload = dest.start_multipart(bucket, &file.to, &metadata, &[]).await?;
    let parts = async {
        let mut parts = Vec::new();
        let mut data = first;
        while !data.is_empty() {
            let number = parts.len() as i32 + 1;
            let length = data.len() as u64;
            let body = counted(ByteStream::from(data), job);
            // The next part is read while this one is sent.
            let both = async { tokio::try_join!(upload.upload_part(number, body, length), reader.next(part)) };
            let (sent, next) = job.until_cancelled(both).await?;
            parts.push(sent);
            data = next;
        }
        Ok(parts)
    }
    .await;
    upload.finish(parts).await
}

/// An object's contents as they arrive, cut into pieces of a set size.
struct PartReader {
    body: ByteStream,
    /// Read from `body` and not handed out yet.
    rest: Bytes,
    /// How much is still to come, going by the size the object was listed with.
    expected: u64,
    ended: bool,
}

impl PartReader {
    fn new(body: ByteStream, size: u64) -> Self {
        Self { body, rest: Bytes::new(), expected: size, ended: false }
    }

    /// The next `limit` bytes; fewer, or none, when the object ends first.
    async fn next(&mut self, limit: usize) -> Result<Bytes> {
        let mut part = BytesMut::with_capacity(self.expected.min(limit as u64) as usize);
        while part.len() < limit {
            if self.rest.is_empty() {
                if self.ended {
                    break;
                }
                match self.body.next().await {
                    Some(chunk) => {
                        self.rest = chunk.map_err(|e| {
                            Error::new(ErrorKind::Network, format!("Reading the original broke off: {e}"))
                        })?;
                    }
                    None => self.ended = true,
                }
                continue;
            }
            let take = self.rest.len().min(limit - part.len());
            part.extend_from_slice(&self.rest.split_to(take));
        }
        self.expected = self.expected.saturating_sub(part.len() as u64);
        Ok(part.freeze())
    }
}

fn snapshot(job: &Job) -> JobSnapshot {
    let finished = *job.finished.lock().unwrap();
    JobSnapshot {
        id: job.id,
        kind: job.kind,
        title: job.title.clone(),
        scope: job.scope.clone(),
        status: job.status.lock().unwrap().clone(),
        bytes_done: job.bytes_done.load(Relaxed),
        bytes_total: job.bytes_total.load(Relaxed),
        items_done: job.items_done.load(Relaxed),
        items_total: job.items_total.load(Relaxed),
        items_failed: job.items_failed.load(Relaxed),
        failures: job.failures.lock().unwrap().clone(),
        elapsed: finished.unwrap_or_else(Instant::now).duration_since(job.started),
        output_path: job.output_path.lock().unwrap().clone(),
    }
}

/// Delete a drag-out folder without holding up the caller.
fn remove_dir(dir: PathBuf) {
    crate::runtime().spawn_blocking(move || {
        let _ = std::fs::remove_dir_all(dir);
    });
}

fn file_label(path: &Path) -> String {
    path.file_name().map_or_else(|| path.display().to_string(), |n| n.to_string_lossy().into_owned())
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct UploadFile {
    path: PathBuf,
    key: String,
    size: u64,
}

/// Expand dropped paths into files and their keys under `prefix`. Symlinks
/// to files are followed; symlinked folders are not, to avoid cycles.
fn collect_uploads(sources: &[PathBuf], prefix: &str) -> Result<Vec<UploadFile>> {
    let mut files = Vec::new();
    for source in sources {
        let meta = std::fs::metadata(source).map_err(|e| Error::io("read", source, &e))?;
        let name = file_label(source);
        if meta.is_file() {
            files.push(UploadFile { path: source.clone(), key: format!("{prefix}{name}"), size: meta.len() });
            continue;
        }
        let mut stack = vec![(source.clone(), format!("{prefix}{name}/"))];
        let mut empty_dirs = Vec::new();
        while let Some((dir, key_prefix)) = stack.pop() {
            let mut any = false;
            for entry in std::fs::read_dir(&dir).map_err(|e| Error::io("read", &dir, &e))? {
                let entry = entry.map_err(|e| Error::io("read", &dir, &e))?;
                let path = entry.path();
                let file_type = entry.file_type().map_err(|e| Error::io("read", &path, &e))?;
                let child = entry.file_name().to_string_lossy().into_owned();
                if file_type.is_dir() {
                    any = true;
                    stack.push((path, format!("{key_prefix}{child}/")));
                } else {
                    let meta = match std::fs::metadata(&path) {
                        Ok(meta) => meta,
                        // A broken symlink: nothing to upload.
                        Err(e) if e.kind() == std::io::ErrorKind::NotFound => continue,
                        Err(e) => return Err(Error::io("read", &path, &e)),
                    };
                    if meta.is_file() {
                        any = true;
                        files.push(UploadFile { path, key: format!("{key_prefix}{child}"), size: meta.len() });
                    }
                }
            }
            if !any {
                empty_dirs.push((dir, key_prefix));
            }
        }
        // Keep empty folders visible: S3 has no folders, only a placeholder object.
        files.extend(empty_dirs.into_iter().map(|(path, key)| UploadFile { path, key, size: 0 }));
    }
    files.sort_by(|a, b| a.key.cmp(&b.key));
    Ok(files)
}

fn part_size(size: u64) -> u64 {
    const MIB: u64 = 1024 * 1024;
    size.div_ceil(MAX_PARTS).div_ceil(MIB).saturating_mul(MIB).max(MIN_PART_SIZE)
}

async fn upload_file(session: &Session, job: &Arc<Job>, bucket: &str, file: &UploadFile) -> Result<()> {
    job.check_cancelled()?;
    if file.key.ends_with('/') {
        return session.create_folder(bucket, &file.key).await;
    }
    let content_type = mime_guess::from_path(&file.path).first_or_octet_stream().essence_str().to_owned();
    let metadata = ObjectMetadata { content_type: Some(content_type), ..ObjectMetadata::default() };
    if file.size <= SINGLE_PUT_LIMIT {
        let body = file_body(&file.path, 0, file.size, job).await?;
        return job.until_cancelled(session.put(bucket, &file.key, &metadata, body, file.size)).await;
    }

    let upload = session.start_multipart(bucket, &file.key, &metadata, &[]).await?;
    let parts = async {
        let part = part_size(file.size);
        let count = file.size.div_ceil(part);
        let gate = Arc::new(Semaphore::new(PART_CONCURRENCY));
        let mut tasks = JoinSet::new();
        for index in 0..count {
            let permit = job.permit(&gate).await?;
            let offset = index * part;
            let length = part.min(file.size - offset);
            let number = (index + 1) as i32;
            let (upload, job, path) = (upload.clone(), job.clone(), file.path.clone());
            tasks.spawn(async move {
                let body = file_body(&path, offset, length, &job).await?;
                let part = job.until_cancelled(upload.upload_part(number, body, length)).await;
                drop(permit);
                part
            });
        }
        let mut parts = Vec::with_capacity(count as usize);
        while let Some(joined) = tasks.join_next().await {
            parts.push(joined??);
        }
        Ok(parts)
    }
    .await;
    upload.finish(parts).await
}

/// A body reading `length` bytes of `path` from `offset`, re-readable for
/// retries, counting what is sent into the job's progress.
async fn file_body(path: &Path, offset: u64, length: u64, job: &Arc<Job>) -> Result<ByteStream> {
    let stream = ByteStream::read_from()
        .path(path)
        .offset(offset)
        .length(Length::Exact(length))
        .buffer_size(READ_BUFFER)
        .build()
        .await
        .map_err(|e| Error::io("read", path, e))?;
    Ok(counted(stream, job))
}

/// `stream`, counting what is sent of it into the job's progress.
fn counted(stream: ByteStream, job: &Arc<Job>) -> ByteStream {
    let job = job.clone();
    let sent = Arc::new(AtomicU64::new(0));
    stream.map(move |body| {
        // A retry starts the body over; take back what the failed attempt counted.
        let previous = sent.swap(0, Relaxed);
        job.bytes_done.fetch_sub(previous, Relaxed);
        SdkBody::from_body_1_x(Counted { inner: body, job: job.clone(), sent: sent.clone() })
    })
}

struct Counted {
    inner: SdkBody,
    job: Arc<Job>,
    sent: Arc<AtomicU64>,
}

impl Body for Counted {
    type Data = Bytes;
    type Error = aws_smithy_types::body::Error;

    fn poll_frame(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Result<Frame<Bytes>, Self::Error>>> {
        let polled = Pin::new(&mut self.inner).poll_frame(cx);
        if let Poll::Ready(Some(Ok(frame))) = &polled
            && let Some(data) = frame.data_ref()
        {
            let n = data.len() as u64;
            self.sent.fetch_add(n, Relaxed);
            self.job.bytes_done.fetch_add(n, Relaxed);
        }
        polled
    }

    fn is_end_stream(&self) -> bool {
        self.inner.is_end_stream()
    }

    fn size_hint(&self) -> SizeHint {
        self.inner.size_hint()
    }
}

/// A download target: the key, and where under the destination it goes.
#[derive(Debug, Clone, PartialEq, Eq)]
struct DownloadFile {
    key: String,
    size: u64,
    path: PathBuf,
}

async fn download_items(
    session: Arc<Session>,
    job: Arc<Job>,
    slots: Arc<Semaphore>,
    bucket: String,
    items: Vec<RemoteItem>,
    dest_dir: PathBuf,
) -> Result<()> {
    let (_, files) = plan_downloads(&session, &job, &bucket, &items, &dest_dir, |_, _| Ok(())).await?;
    let output = match (items.as_slice(), files.as_slice()) {
        ([only], [file]) if !only.is_folder() => file.path.clone(),
        _ => dest_dir,
    };
    *job.output_path.lock().unwrap() = Some(output);
    fetch_files(session, job, slots, bucket, files).await
}

/// Where each of `items` goes under `dest_dir`, in their order, and every
/// file to fetch for them. `admit` is told the files and bytes found so far
/// and can refuse to go on.
async fn plan_downloads(
    session: &Session,
    job: &Job,
    bucket: &str,
    items: &[RemoteItem],
    dest_dir: &Path,
    admit: fn(u64, u64) -> Result<()>,
) -> Result<(Vec<PathBuf>, Vec<DownloadFile>)> {
    tokio::fs::create_dir_all(dest_dir).await.map_err(|e| Error::io("create", dest_dir, &e))?;

    let mut roots = Vec::with_capacity(items.len());
    let mut files = Vec::new();
    let mut bytes = 0u64;
    let mut taken = HashSet::new();
    for item in items {
        job.check_cancelled()?;
        let root = unique_path(dest_dir, key_label(&item.key), &mut taken);
        if item.is_folder() {
            tokio::fs::create_dir_all(&root).await.map_err(|e| Error::io("create", &root, &e))?;
            session
                .list_keys(bucket, &item.key, |page| {
                    job.check_cancelled()?;
                    for (key, size) in page {
                        if let Some(relative) = safe_relative_path(&key[item.key.len()..]) {
                            bytes += size;
                            files.push(DownloadFile { path: root.join(relative), key, size });
                        }
                    }
                    admit(files.len() as u64, bytes)
                })
                .await?;
        } else {
            bytes += item.size;
            files.push(DownloadFile { key: item.key.clone(), size: item.size, path: root.clone() });
            admit(files.len() as u64, bytes)?;
        }
        roots.push(root);
    }
    Ok((roots, files))
}

/// Download `files` as the job's work, counting them into it.
async fn fetch_files(
    session: Arc<Session>,
    job: Arc<Job>,
    slots: Arc<Semaphore>,
    bucket: String,
    files: Vec<DownloadFile>,
) -> Result<()> {
    job.items_total.store(files.len() as u64, Relaxed);
    job.bytes_total.store(files.iter().map(|f| f.size).sum(), Relaxed);
    run_each(
        &job,
        slots,
        files,
        |file| file.key.clone(),
        |file| {
            let (session, job, bucket) = (session.clone(), job.clone(), bucket.clone());
            async move { download_file(&session, &job, &bucket, &file).await }
        },
    )
    .await
}

async fn download_file(session: &Session, job: &Job, bucket: &str, file: &DownloadFile) -> Result<()> {
    job.check_cancelled()?;
    if is_placeholder(&file.key, file.size) {
        return tokio::fs::create_dir_all(&file.path).await.map_err(|e| Error::io("create", &file.path, &e));
    }
    if let Some(parent) = file.path.parent() {
        tokio::fs::create_dir_all(parent).await.map_err(|e| Error::io("create", parent, &e))?;
    }
    let mut body = session.get(bucket, &file.key).await?;
    let partial = partial_path(&file.path);
    let result = async {
        let handle = tokio::fs::File::create(&partial).await.map_err(|e| Error::io("write", &partial, &e))?;
        let mut writer = tokio::io::BufWriter::with_capacity(WRITE_BUFFER, handle);
        while let Some(chunk) = job.until_cancelled(async { Ok(body.next().await) }).await? {
            let chunk = chunk.map_err(|e| Error::new(ErrorKind::Network, format!("The download broke off: {e}")))?;
            writer.write_all(&chunk).await.map_err(|e| Error::io("write", &partial, &e))?;
            job.bytes_done.fetch_add(chunk.len() as u64, Relaxed);
        }
        writer.flush().await.map_err(|e| Error::io("write", &partial, &e))?;
        tokio::fs::rename(&partial, &file.path).await.map_err(|e| Error::io("save", &file.path, &e))
    }
    .await;
    if result.is_err() {
        let _ = tokio::fs::remove_file(&partial).await;
    }
    result
}

fn partial_path(path: &Path) -> PathBuf {
    let mut name = path.file_name().map(|n| n.to_os_string()).unwrap_or_default();
    name.push(".bucky-part");
    path.with_file_name(name)
}

/// `dir/name`, or `dir/name (1).ext` and so on when that exists on disk or
/// was already handed out in this job.
fn unique_path(dir: &Path, name: &str, taken: &mut HashSet<PathBuf>) -> PathBuf {
    let name = sanitize_component(name);
    let candidate = dir.join(&name);
    if !candidate.exists() && taken.insert(candidate.clone()) {
        return candidate;
    }
    let (stem, ext) = split_extension(&name);
    for n in 1.. {
        let candidate = dir.join(format!("{stem} ({n}){ext}"));
        if !candidate.exists() && taken.insert(candidate.clone()) {
            return candidate;
        }
    }
    unreachable!()
}

fn sanitize_component(name: &str) -> String {
    let cleaned: String = name.chars().map(|c| if c == '/' || c == '\0' { '_' } else { c }).collect();
    match cleaned.as_str() {
        "" | "." | ".." => "_".to_owned(),
        _ => cleaned,
    }
}

/// A key's remainder as a path that stays inside the destination: empty,
/// `.` and `..` segments are dropped.
fn safe_relative_path(relative: &str) -> Option<PathBuf> {
    let mut path = PathBuf::new();
    for segment in relative.split('/') {
        if segment.is_empty() || segment == "." || segment == ".." {
            continue;
        }
        path.push(sanitize_component(segment));
    }
    let keeps_inside = path.components().all(|c| matches!(c, Component::Normal(_)));
    (keeps_inside && !path.as_os_str().is_empty()).then_some(path)
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;
    use std::sync::atomic::AtomicU16;

    use super::*;
    use crate::config::{Connection, Provider};
    use crate::credentials::Credentials;

    #[test]
    fn part_sizes_stay_within_limits() {
        assert_eq!(part_size(100 * 1024 * 1024), MIN_PART_SIZE);
        let huge = 5 * 1024 * 1024 * 1024 * 1024u64; // 5 TiB
        let part = part_size(huge);
        assert!(huge.div_ceil(part) <= MAX_PARTS);
        assert_eq!(part % (1024 * 1024), 0);
    }

    #[test]
    fn relative_paths_cannot_escape() {
        assert_eq!(safe_relative_path("a/b.txt"), Some(PathBuf::from("a/b.txt")));
        assert_eq!(safe_relative_path("../../etc/passwd"), Some(PathBuf::from("etc/passwd")));
        assert_eq!(safe_relative_path("/abs//x"), Some(PathBuf::from("abs/x")));
        assert_eq!(safe_relative_path("./"), None);
        assert_eq!(safe_relative_path(""), None);
    }

    #[test]
    fn unique_paths_avoid_existing_and_taken_names() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("a.txt"), b"").unwrap();
        let mut taken = HashSet::new();
        assert_eq!(unique_path(dir.path(), "a.txt", &mut taken), dir.path().join("a (1).txt"));
        assert_eq!(unique_path(dir.path(), "a.txt", &mut taken), dir.path().join("a (2).txt"));
        assert_eq!(unique_path(dir.path(), "folder", &mut taken), dir.path().join("folder"));
        assert_eq!(unique_path(dir.path(), "folder", &mut taken), dir.path().join("folder (1)"));
        assert_eq!(unique_path(dir.path(), ".hidden", &mut taken), dir.path().join(".hidden"));
        assert_eq!(unique_path(dir.path(), "..", &mut taken), dir.path().join("_"));
    }

    #[test]
    fn collects_folder_uploads_with_structure_and_empty_dirs() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("photos");
        std::fs::create_dir_all(root.join("2024")).unwrap();
        std::fs::create_dir_all(root.join("empty")).unwrap();
        std::fs::write(root.join("2024/a.jpg"), b"abc").unwrap();
        std::fs::write(root.join("b.jpg"), b"ab").unwrap();
        let single = dir.path().join("note.txt");
        std::fs::write(&single, b"x").unwrap();

        let files = collect_uploads(&[root, single], "up/").unwrap();
        let keys: Vec<(&str, u64)> = files.iter().map(|f| (f.key.as_str(), f.size)).collect();
        assert_eq!(
            keys,
            [("up/note.txt", 1), ("up/photos/2024/a.jpg", 3), ("up/photos/b.jpg", 2), ("up/photos/empty/", 0),]
        );
    }

    #[test]
    fn renamed_and_moved_keys_keep_the_folder_slash() {
        let folder = RemoteItem { key: "a/b/".into(), size: 0 };
        let file = RemoteItem { key: "a/x.txt".into(), size: 1 };
        assert_eq!(folder.renamed("c/"), "a/c/");
        assert_eq!(file.renamed("sub/y.txt"), "a/sub/y.txt");
        assert_eq!(folder.moved_into("z/"), "z/b/");
        assert_eq!(file.moved_into(""), "x.txt");
    }

    /// A server on this machine whose only bucket, `bucket`, holds `objects`.
    struct Server {
        endpoint: String,
        objects: Arc<Mutex<BTreeMap<String, String>>>,
        /// What listing and reading is answered with; anything but 200 refuses it.
        reading: Arc<AtomicU16>,
    }

    impl Server {
        fn holding(objects: &[(&str, &str)]) -> Self {
            let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
            let endpoint = format!("http://{}", listener.local_addr().unwrap());
            let objects = objects.iter().map(|(key, contents)| (key.to_string(), contents.to_string())).collect();
            let objects = Arc::new(Mutex::new(objects));
            let reading = Arc::new(AtomicU16::new(200));
            let (held, read) = (objects.clone(), reading.clone());
            std::thread::spawn(move || {
                for client in listener.incoming() {
                    let (held, read) = (held.clone(), read.clone());
                    std::thread::spawn(move || Self::serve(client.unwrap(), &held, read.load(Relaxed)));
                }
            });
            Self { endpoint, objects, reading }
        }

        fn session(&self, connection_id: &str) -> Arc<Session> {
            let mut connection = Connection::new("test", Provider::Custom);
            connection.id = connection_id.into();
            connection.endpoint = self.endpoint.clone();
            connection.path_style = true;
            let credentials =
                Credentials { access_key_id: "key".into(), secret_access_key: "secret".into(), session_token: None };
            Arc::new(Session::new(&connection, credentials).unwrap())
        }

        fn serve(mut client: std::net::TcpStream, objects: &Mutex<BTreeMap<String, String>>, reading: u16) {
            use std::io::{BufRead, Read, Write};

            let mut reader = std::io::BufReader::new(client.try_clone().unwrap());
            let mut head = String::new();
            while !head.ends_with("\r\n\r\n") {
                if reader.read_line(&mut head).unwrap_or(0) == 0 {
                    return;
                }
            }
            let header = |name: &str| head.lines().find_map(|line| line.strip_prefix(name)?.strip_prefix(": "));
            let mut body = vec![0; header("content-length").map_or(0, |length| length.parse().unwrap())];
            reader.read_exact(&mut body).unwrap();
            let request = head.lines().next().unwrap();
            let (status, answer) = if reading != 200 && (request.starts_with("GET") || request.starts_with("HEAD")) {
                (reading, String::new())
            } else {
                Self::answer(request, header("x-amz-copy-source"), std::str::from_utf8(&body).unwrap(), objects)
            };
            let length = answer.len();
            let answer = if request.starts_with("HEAD") { "" } else { &answer };
            let _ =
                write!(client, "HTTP/1.1 {status} -\r\nconnection: close\r\ncontent-length: {length}\r\n\r\n{answer}");
        }

        fn answer(
            request: &str,
            copied: Option<&str>,
            body: &str,
            objects: &Mutex<BTreeMap<String, String>>,
        ) -> (u16, String) {
            let decoded = |text: &str| percent_encoding::percent_decode_str(text).decode_utf8().unwrap().into_owned();
            let mut objects = objects.lock().unwrap();
            let mut words = request.split(' ');
            let (method, target) = (words.next().unwrap(), words.next().unwrap());
            let (path, query) = target.split_once('?').unwrap_or((target, ""));
            let key = decoded(path.trim_start_matches("/bucket").trim_start_matches('/'));
            match method {
                "GET" if query.contains("list-type=2") => {
                    let prefix = query.split('&').find_map(|part| part.strip_prefix("prefix=")).unwrap_or_default();
                    let prefix = decoded(prefix);
                    let listed = objects.iter().filter(|(key, _)| key.starts_with(&prefix)).map(|(key, contents)| {
                        format!("<Contents><Key>{key}</Key><Size>{}</Size></Contents>", contents.len())
                    });
                    (200, format!("<ListBucketResult>{}</ListBucketResult>", listed.collect::<String>()))
                }
                "GET" if query.starts_with("acl") => (501, "<Error><Code>NotImplemented</Code></Error>".into()),
                "GET" | "HEAD" => objects.get(&key).map_or((404, String::new()), |contents| (200, contents.clone())),
                "PUT" => {
                    let contents = match copied {
                        Some(source) => objects[&decoded(source.strip_prefix("bucket/").unwrap())].clone(),
                        None => body.to_owned(),
                    };
                    objects.insert(key, contents);
                    (200, "<CopyObjectResult/>".into())
                }
                "POST" if query.starts_with("delete") => {
                    for part in body.split("<Key>").skip(1) {
                        objects.remove(part.split_once("</Key>").unwrap().0);
                    }
                    (200, "<DeleteResult/>".into())
                }
                _ => panic!("{request}"),
            }
        }
    }

    #[test]
    fn a_file_named_like_a_folder_is_only_itself() {
        type Start<'a> = &'a dyn Fn(&Arc<Transfers>, &Server, RemoteItem) -> JobId;

        const HELD: [(&str, &str); 4] =
            [("a/photos/", "object"), ("a/photos/1.jpg", "1"), ("a/x", ""), ("a/x.txt", "x")];
        // A search lists the object as a file, the folder it is in lists a folder of the same key.
        let page =
            crate::runtime().block_on(Server::holding(&HELD).session("here").list_page("bucket", "", true, None));
        let entry = page.unwrap().entries.into_iter().find(|entry| &*entry.name == "a/photos/").unwrap();
        assert!(!entry.is_folder());
        let file = RemoteItem { key: entry.key(""), size: entry.size };
        let folder = RemoteItem { key: "a/photos/".into(), size: 0 };

        // What `start` adds to the bucket and takes from it, and the folders it reports as changed throughout.
        let changes = |item: &RemoteItem, start: Start| {
            let server = Server::holding(&HELD);
            let transfers = Transfers::new(2);
            let id = start(&transfers, &server, item.clone());
            while transfers.has_running() {
                std::thread::sleep(Duration::from_millis(1));
            }
            let job = transfers.snapshot(id).unwrap();
            assert_eq!(job.status, JobStatus::Done, "{} {:?}", job.title, job.failures);
            let (before, after) = (Server::holding(&HELD).objects, server.objects);
            let (before, after) = (before.lock().unwrap(), after.lock().unwrap());
            let missing = |from: &BTreeMap<String, String>, other: &BTreeMap<String, String>| {
                let entries = from.iter().filter(|(key, _)| !other.contains_key(*key));
                entries.map(|(key, contents)| format!("{key}={contents}")).collect::<Vec<_>>().join(" ")
            };
            (missing(&after, &before), missing(&before, &after), job.scope.trees.join(" "))
        };
        let expect = |item: &RemoteItem, start: Start, added: &str, removed: &str, trees: &str| {
            assert_eq!(changes(item, start), (added.into(), removed.into(), trees.into()));
        };
        let bucket = || "bucket".to_owned();

        let delete: Start = &|t, server, item| t.delete(server.session("here"), bucket(), vec![item]);
        expect(&file, delete, "", "a/photos/=object", "");
        expect(&folder, delete, "", "a/photos/=object a/photos/1.jpg=1", "a/photos/");
        let empty = RemoteItem { key: "a/x".into(), size: 0 };
        expect(&empty, delete, "", "a/x=", "");

        let rename: Start = &|t, server, item| t.rename(server.session("here"), bucket(), item, "pics".into());
        expect(&file, rename, "a/pics=object", "a/photos/=object", "");
        expect(
            &folder,
            rename,
            "a/pics/=object a/pics/1.jpg=1",
            "a/photos/=object a/photos/1.jpg=1",
            "a/photos/ a/pics/",
        );

        let move_up: Start = &|t, server, item| t.move_items(server.session("here"), bucket(), vec![item], "".into());
        expect(&file, move_up, "photos=object", "a/photos/=object", "");
        expect(
            &folder,
            move_up,
            "photos/=object photos/1.jpg=1",
            "a/photos/=object a/photos/1.jpg=1",
            "a/photos/ photos/",
        );
        // The folder of the same key is another folder to it, not itself.
        let move_in: Start =
            &|t, server, item| t.move_items(server.session("here"), bucket(), vec![item], "a/photos/".into());
        expect(&file, move_in, "a/photos/photos=object", "a/photos/=object", "");

        let copy = |t: &Arc<Transfers>, server: &Server, item, to: &str, dest: &str| {
            let source = CopySource { session: server.session("here"), bucket: bucket(), items: vec![item] };
            t.copy_items(source, server.session(to), bucket(), dest.into(), false)
        };
        for to in ["here", "there"] {
            let copy_up: Start = &|t, server, item| copy(t, server, item, to, "");
            expect(&file, copy_up, "photos=object", "", "");
            expect(&folder, copy_up, "photos/=object photos/1.jpg=1", "", "photos/");
        }
        let duplicate: Start = &|t, server, item| copy(t, server, item, "here", "a/");
        expect(&file, duplicate, "a/photos (copy)=object", "", "");
        expect(&folder, duplicate, "a/photos (copy)/=object a/photos (copy)/1.jpg=1", "", "");

        let downloaded = |item: &RemoteItem| {
            let dir = tempfile::tempdir().unwrap();
            let download: Start =
                &|t, server, item| t.download(server.session("here"), bucket(), vec![item], dir.path().into());
            expect(item, download, "", "", "");
            ["photos", "photos/1.jpg"].map(|name| std::fs::read_to_string(dir.path().join(name)).ok())
        };
        assert_eq!(downloaded(&file), [Some("object".into()), None]);
        assert_eq!(downloaded(&folder), [None, Some("1".into())]);
    }

    #[test]
    fn creating_a_folder_keeps_the_contents_of_an_object_with_its_key() {
        let server = Server::holding(&[("a/photos/", "object"), ("b/1.jpg", "1"), ("empty/photos/", "")]);
        let held = |key: &str| server.objects.lock().unwrap().get(key).cloned();
        let session = server.session("here");
        let create = |prefix: &str| crate::runtime().block_on(session.create_folder("bucket", prefix));
        for prefix in ["a/photos/", "a/photos/new/", "b/"] {
            create(prefix).unwrap();
        }
        assert_eq!(held("a/photos/").as_deref(), Some("object"));
        assert_eq!(held("a/photos/new/").as_deref(), Some(""));
        assert_eq!(held("b/").as_deref(), Some(""), "a folder that only its files make show gets a placeholder");

        // Uploading an empty folder and copying one from another connection create it too.
        let local = tempfile::tempdir().unwrap();
        let empty = local.path().join("photos");
        std::fs::create_dir(&empty).unwrap();
        let transfers = Transfers::new(1);
        let finish = |id| {
            while transfers.has_running() {
                std::thread::sleep(Duration::from_millis(1));
            }
            assert_eq!(transfers.snapshot(id).unwrap().status, JobStatus::Done);
            assert_eq!(held("a/photos/").as_deref(), Some("object"));
        };
        finish(transfers.upload(session.clone(), "bucket".into(), "a/".into(), vec![empty]));
        let items = vec![RemoteItem { key: "empty/photos/".into(), size: 0 }];
        let source = CopySource { session: server.session("there"), bucket: "bucket".into(), items };
        finish(transfers.copy_items(source, session.clone(), "bucket".into(), "a/".into(), true));

        // A key that may only write can't ask, and still creates folders.
        server.reading.store(403, Relaxed);
        create("inbox/").unwrap();
        assert_eq!(held("inbox/").as_deref(), Some(""));
        // Without an answer for another reason, there may be contents to lose.
        server.reading.store(400, Relaxed);
        assert!(create("a/photos/").is_err());
        assert_eq!(held("a/photos/").as_deref(), Some("object"));
    }

    /// A body that arrives in the given pieces.
    struct Chunks(std::collections::VecDeque<Bytes>);

    impl Body for Chunks {
        type Data = Bytes;
        type Error = aws_smithy_types::body::Error;

        fn poll_frame(
            mut self: Pin<&mut Self>,
            _: &mut Context<'_>,
        ) -> Poll<Option<Result<Frame<Bytes>, Self::Error>>> {
            Poll::Ready(self.0.pop_front().map(|chunk| Ok(Frame::data(chunk))))
        }
    }

    #[test]
    fn parts_are_cut_to_size_however_the_contents_arrive() {
        let data: Vec<u8> = (0..=255u8).cycle().take(1010).collect();
        let mut rest = Bytes::from(data.clone());
        let mut chunks: std::collections::VecDeque<Bytes> =
            [1, 300, 0, 249, 251].into_iter().map(|len| rest.split_to(len)).collect();
        chunks.push_back(rest);
        // The listed size is only a hint: this object grew since.
        let mut reader = PartReader::new(ByteStream::new(SdkBody::from_body_1_x(Chunks(chunks))), 10);
        let parts = crate::runtime().block_on(async {
            let mut parts = Vec::new();
            for _ in 0..6 {
                parts.push(reader.next(250).await.unwrap());
            }
            parts
        });
        assert_eq!(parts.iter().map(Bytes::len).collect::<Vec<_>>(), [250, 250, 250, 250, 10, 0]);
        assert_eq!(parts.concat(), data);
    }

    #[test]
    fn copies_are_refused_where_they_would_overwrite_their_source() {
        use crate::config::{Connection, Provider};
        use crate::credentials::Credentials;

        let session = |connection: &Connection| {
            let credentials =
                Credentials { access_key_id: "key".into(), secret_access_key: "secret".into(), session_token: None };
            Arc::new(Session::new(connection, credentials).unwrap())
        };
        let here = session(&Connection::new("here", Provider::Custom));
        let route = |dest: &Arc<Session>, bucket: &str| CopyRoute {
            source: here.clone(),
            source_bucket: "b".into(),
            dest: dest.clone(),
            bucket: bucket.into(),
        };
        // Allowed to replace, a copy asks the provider nothing about these targets.
        let target = |route: &CopyRoute, item: &RemoteItem, folder: &str, claimed: &HashSet<String>| {
            crate::runtime()
                .block_on(copy_target(route, item, folder, true, claimed))
                .map_err(|e| e.message().to_owned())
        };
        let none = HashSet::new();
        let same = route(&here, "b");
        let folder = RemoteItem { key: "a/b/".into(), size: 0 };
        assert_eq!(target(&same, &folder, "x/", &none), Ok("x/b/".into()));
        assert!(target(&same, &folder, "a/b/", &none).is_err(), "into itself");
        assert!(target(&same, &folder, "a/b/c/", &none).is_err(), "into a folder of its own");
        let inner = RemoteItem { key: "a/a/".into(), size: 0 };
        assert!(target(&same, &inner, "", &none).is_err(), "over the folder it is in");
        // An object named like the folder it is in is no such case.
        let file = RemoteItem { key: "ab/ab".into(), size: 1 };
        assert_eq!(target(&same, &file, "", &none), Ok("ab".into()));

        // In another bucket or on another connection, the same keys are other objects.
        assert_eq!(target(&route(&here, "other"), &folder, "a/b/", &none), Ok("a/b/b/".into()));
        let there = session(&Connection::new("there", Provider::Custom));
        assert_eq!(target(&route(&there, "b"), &folder, "a/b/", &none), Ok("a/b/b/".into()));

        // Two items of one name can't both land in the folder.
        let claimed = HashSet::from(["x/b/".to_owned()]);
        assert!(target(&same, &folder, "x/", &claimed).is_err());
    }

    #[test]
    fn scopes_touch_listings_of_the_changed_folders() {
        let scope = JobScope {
            connection_id: "c".into(),
            bucket: "b".into(),
            prefixes: vec!["a/x/".into()],
            trees: vec!["t/gone/".into()],
        };
        assert!(scope.touches("c", "b", "a/x/", false));
        assert!(!scope.touches("c", "b", "a/", false), "a folder listing shows only its own level");
        assert!(scope.touches("c", "b", "a/", true), "a search below a/ shows a/x/");
        assert!(!scope.touches("c", "b", "a/x/y/", true));
        assert!(scope.touches("c", "b", "t/gone/deep/", false), "a listing inside a changed tree");
        assert!(scope.touches("c", "b", "t/", true), "a search covering a changed tree");
        assert!(!scope.touches("c", "b", "t/", false));
        assert!(!scope.touches("c", "other", "a/x/", false));
        assert!(!scope.touches("d", "b", "a/x/", false));
    }

    #[test]
    fn a_drag_out_over_the_limit_offers_nothing_and_deletes_its_folder() {
        let credentials =
            Credentials { access_key_id: "key".into(), secret_access_key: "secret".into(), session_token: None };
        let session = Arc::new(Session::new(&Connection::new("test", Provider::Custom), credentials).unwrap());
        let cache = tempfile::tempdir().unwrap();
        let items = (0..=drag_out::MAX_FILES).map(|n| RemoteItem { key: format!("{n}.txt"), size: 1 }).collect();
        let transfers = Transfers::new(1);
        // Refused while its files are counted, before anything is asked of the endpoint.
        let id = transfers.drag_out(session, "bucket".into(), items, cache.path().into());
        let dir = cache.path().join(id.to_string());
        for _ in 0..500 {
            if transfers.drag_state(id) == DragState::Gone && !dir.exists() {
                break;
            }
            std::thread::sleep(Duration::from_millis(10));
        }
        assert_eq!(transfers.drag_state(id), DragState::Gone);
        assert!(!dir.exists(), "the refused download's folder is left behind");
    }
}
