//! Long-running work the user starts and watches: uploads, downloads,
//! deletes, renames, moves and copies. Each is a [`Job`] with live counters
//! the UI samples; uploads, downloads and copies between connections share
//! one limit on files in flight.

use std::collections::HashSet;
use std::os::unix::fs::{FileExt, MetadataExt};
use std::path::{Component, Path, PathBuf};
use std::pin::Pin;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering::Relaxed};
use std::sync::{Arc, Mutex};
use std::task::{Context, Poll, ready};
use std::time::{Duration, Instant, SystemTime};

use aws_sdk_s3::primitives::ByteStream;
use aws_smithy_types::body::SdkBody;
use bytes::{Bytes, BytesMut};
use http_body::{Body, Frame, SizeHint};
use tokio::io::AsyncWriteExt;
use tokio::sync::{OwnedSemaphorePermit, Semaphore};
use tokio::task::{JoinHandle, JoinSet};
use tokio_util::sync::CancellationToken;

use crate::claims::{Claim, Claims};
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
    /// Delete a bucket, with what is in it only when that was confirmed; see
    /// [`BucketDeletion`].
    DeleteBucket,
    /// Download to a private cache, then hand the file to another application.
    Open,
    /// Download to a private cache, for dragging the files to another application.
    DragOut,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum JobStatus {
    Running,
    /// Told to stop, and waiting for a request that can't be broken off.
    Cancelling,
    Done,
    /// Finished, but some items failed; the count is in `items_failed`.
    Partial,
    Failed(String),
    Cancelled,
}

impl JobStatus {
    pub fn is_finished(&self) -> bool {
        !matches!(self, Self::Running | Self::Cancelling)
    }
}

/// How a job ended.
#[derive(Debug, Clone, PartialEq, Eq)]
enum Outcome {
    Done,
    Partial,
    Failed(String),
    Cancelled,
}

impl From<Outcome> for JobStatus {
    fn from(outcome: Outcome) -> Self {
        match outcome {
            Outcome::Done => Self::Done,
            Outcome::Partial => Self::Partial,
            Outcome::Failed(message) => Self::Failed(message),
            Outcome::Cancelled => Self::Cancelled,
        }
    }
}

/// Where a job is in its life. [`JobStatus`] is this flattened, for drawing.
enum JobState {
    Running,
    /// Its work has been told to stop, but may still end any way.
    Cancelling,
    Ended {
        at: Instant,
        outcome: Outcome,
    },
}

/// How much a job has to do.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Total {
    /// Not known yet. A job that is stopped or refused early, or a move that
    /// finds nothing to move, ends without ever knowing.
    Counting,
    /// What the job found, which may be nothing. A move counts each item when
    /// it gets to it, so its total grows. An upload corrects its bytes when it
    /// gets to a file whose size has changed. For any other job it is final.
    Counted { items: u64, bytes: u64 },
}

impl Total {
    fn add(&mut self, items: u64, bytes: u64) {
        let (items_before, bytes_before) = match *self {
            Self::Counting => (0, 0),
            Self::Counted { items, bytes } => (items, bytes),
        };
        *self = Self::Counted { items: items_before + items, bytes: bytes_before + bytes };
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

/// What the user agreed to lose when they confirmed deleting a bucket.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BucketDeletion {
    /// The bucket alone, which they were told is empty. If something is in it
    /// by now, the bucket and its objects are kept.
    IfEmpty,
    /// The bucket and everything in it.
    WithObjects,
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
    /// The innermost lock: take no other while holding it. It is changed with
    /// the engine's `jobs` (to stop the job) or `finished` (to end it) held.
    state: Mutex<JobState>,
    /// How the work hears that the job is `Cancelling`.
    cancel: CancellationToken,
    total: Mutex<Total>,
    bytes_done: AtomicU64,
    items_done: AtomicU64,
    items_failed: AtomicU64,
    failures: Mutex<Vec<(String, String)>>,
    started: Instant,
    /// The downloaded file, or the folder several downloads went into; set
    /// once the files are known, before they arrive. A single file's path
    /// changes when it has to be saved under another name.
    output_path: Mutex<Option<PathBuf>>,
    /// Left off the list: a drag-out download, until its drag leaves the window.
    hidden: AtomicBool,
}

impl Job {
    fn new(id: JobId, kind: JobKind, title: String, scope: JobScope) -> Self {
        Self {
            id,
            kind,
            title,
            scope,
            state: Mutex::new(JobState::Running),
            cancel: CancellationToken::new(),
            total: Mutex::new(Total::Counting),
            bytes_done: AtomicU64::new(0),
            items_done: AtomicU64::new(0),
            items_failed: AtomicU64::new(0),
            failures: Mutex::new(Vec::new()),
            started: Instant::now(),
            output_path: Mutex::new(None),
            hidden: AtomicBool::new(kind == JobKind::DragOut),
        }
    }

    fn has_ended(&self) -> bool {
        matches!(*self.state.lock().unwrap(), JobState::Ended { .. })
    }

    /// Tell the job's work to stop. A job that has ended stays as it ended.
    fn stop(&self) {
        self.cancel.cancel();
        let mut state = self.state.lock().unwrap();
        if matches!(*state, JobState::Running) {
            *state = JobState::Cancelling;
        }
    }

    fn end(&self, outcome: Outcome) {
        *self.state.lock().unwrap() = JobState::Ended { at: Instant::now(), outcome };
    }

    /// How the job ends, now that its work returned `result`.
    fn outcome(&self, result: Result<()>) -> Outcome {
        match result {
            Err(e) if e.is_cancelled() || self.cancel.is_cancelled() => return Outcome::Cancelled,
            Err(e) => return Outcome::Failed(e.message().to_owned()),
            Ok(()) => {}
        }
        let failed = self.items_failed.load(Relaxed);
        if failed == 0 {
            return Outcome::Done;
        }
        match self.total() {
            Total::Counted { items, .. } if failed < items => Outcome::Partial,
            _ => {
                let first = self.failures.lock().unwrap().first().map(|(_, message)| message.clone());
                Outcome::Failed(first.unwrap_or_else(|| "Failed".to_owned()))
            }
        }
    }

    fn total(&self) -> Total {
        *self.total.lock().unwrap()
    }

    /// Add what was found to do to the job's total.
    fn count(&self, items: u64, bytes: u64) {
        self.total.lock().unwrap().add(items, bytes);
    }

    /// An item that was counted with `before` bytes has `now` bytes.
    fn recount(&self, before: u64, now: u64) {
        if let Total::Counted { bytes, .. } = &mut *self.total.lock().unwrap() {
            *bytes = *bytes - before + now;
        }
    }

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
    pub total: Total,
    pub bytes_done: u64,
    pub items_done: u64,
    pub items_failed: u64,
    pub failures: Vec<(String, String)>,
    pub elapsed: Duration,
    pub output_path: Option<PathBuf>,
}

impl JobSnapshot {
    /// 0.0–1.0, by bytes when there are any, else by items; `None` while uncounted.
    pub fn fraction(&self) -> Option<f32> {
        let (done, total) = match self.total {
            Total::Counting => return None,
            // Nothing to do is all done.
            Total::Counted { items: 0, bytes: 0 } => return Some(1.0),
            Total::Counted { items, bytes: 0 } => (self.items_done, items),
            Total::Counted { bytes, .. } => (self.bytes_done, bytes),
        };
        Some((done as f64 / total as f64).min(1.0) as f32)
    }
}

pub struct Transfers {
    jobs: Mutex<Vec<Arc<Job>>>,
    next_id: AtomicU64,
    /// Files in flight across all jobs.
    slots: Arc<Semaphore>,
    /// Jobs that finished since the last [`Transfers::take_finished`]: the
    /// jobs themselves, as they may leave the list before then.
    finished: Mutex<Vec<Arc<Job>>>,
    /// What drag-out jobs downloaded and may hand to other applications.
    drag_folders: Folders,
    /// The names running jobs write to. A job's work owns its claims, so they
    /// go however it ends, and before the job counts as ended.
    claims: Claims,
}

impl Transfers {
    pub fn new(parallel_files: usize) -> Arc<Self> {
        Arc::new(Self {
            jobs: Mutex::new(Vec::new()),
            next_id: AtomicU64::new(1),
            slots: Arc::new(Semaphore::new(parallel_files.clamp(1, 32))),
            finished: Mutex::new(Vec::new()),
            drag_folders: Folders::default(),
            claims: Claims::default(),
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
        self.jobs.lock().unwrap().iter().any(|j| !j.has_ended())
    }

    /// Jobs that finished since the last call, also when they were cleared
    /// from the list meanwhile, but none that were never on it.
    pub fn take_finished(&self) -> Vec<JobSnapshot> {
        let finished = std::mem::take(&mut *self.finished.lock().unwrap());
        finished.iter().filter(|job| !job.hidden.load(Relaxed)).map(|job| snapshot(job)).collect()
    }

    pub fn cancel(&self, id: JobId) {
        if let Some(job) = self.jobs.lock().unwrap().iter().find(|j| j.id == id) {
            job.stop();
        }
    }

    /// Cancel every job and wait for them to end, but no longer than `limit`:
    /// one that was uploading in parts still has to abort that on the server.
    /// For quitting, once nothing starts jobs any more. It blocks the calling
    /// thread, so don't call it from the I/O runtime.
    pub fn shut_down(&self, limit: Duration) {
        for job in self.jobs.lock().unwrap().iter() {
            job.stop();
        }
        let deadline = Instant::now() + limit;
        while self.has_running() && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(10));
        }
    }

    /// Forget finished jobs.
    pub fn clear_finished(&self) {
        self.jobs.lock().unwrap().retain(|j| !j.has_ended());
    }

    pub fn dismiss(&self, id: JobId) {
        self.jobs.lock().unwrap().retain(|j| j.id != id || !j.has_ended());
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
        // One being cancelled gives its folder up, however its work ends.
        let running = jobs.iter().any(|j| j.id == id && matches!(*j.state.lock().unwrap(), JobState::Running));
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
                jobs[at].stop();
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
        let job = Arc::new(Job::new(self.next_id.fetch_add(1, Relaxed), kind, title, scope));
        let id = job.id;
        {
            let mut jobs = self.jobs.lock().unwrap();
            jobs.push(job.clone());
            let finished = jobs.iter().filter(|j| j.has_ended()).count();
            if finished > KEPT_FINISHED {
                let mut excess = finished - KEPT_FINISHED;
                jobs.retain(|j| {
                    if excess > 0 && j.has_ended() {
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
            let outcome = job.outcome(result);
            // Publish under the `finished` lock: whoever sees the final status
            // and then calls `take_finished` also gets this job.
            let mut finished = this.finished.lock().unwrap();
            // A drag-out folder outlives its job only complete, and only if
            // nobody discarded it meanwhile.
            let complete = outcome == Outcome::Done && !job.cancel.is_cancelled();
            if let Some(dir) = this.drag_folders.end(job.id, complete) {
                remove_dir(dir);
            }
            job.end(outcome);
            finished.push(job);
        });
        id
    }

    /// Upload local files and folders into `prefix`. A dropped folder keeps
    /// its name and structure: `photos/2024/a.jpg` lands at
    /// `prefix/photos/2024/a.jpg`. Objects already there are replaced, but
    /// not a name another running job is moving or copying something to.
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
        let claims = self.claims.clone();
        self.start(JobKind::Upload, title, scope, move |job, slots| async move {
            let files = tokio::task::spawn_blocking(move || collect_uploads(&sources, &prefix)).await??;
            job.count(files.len() as u64, files.iter().map(|f| f.size).sum());
            run_each(
                &job,
                slots,
                claim_uploads(&claims, &session, &job, &bucket, files),
                |(file, _)| file.path.display().to_string(),
                |(file, claim)| {
                    let (session, job, bucket) = (session.clone(), job.clone(), bucket.clone());
                    async move {
                        // Claimed since the start, and let go once the file is up.
                        let _claimed = claim;
                        upload_file(&session, &job, &bucket, &file).await
                    }
                },
            )
            .await
        })
    }

    /// Download objects and folders into `dest_dir`. Names that already
    /// exist there, or that another job is downloading to, get a ` (1)`
    /// suffix rather than being overwritten.
    pub fn download(
        self: &Arc<Self>,
        session: Arc<Session>,
        bucket: String,
        items: Vec<RemoteItem>,
        dest_dir: PathBuf,
    ) -> JobId {
        let title = title("Download", items.len(), items.first().map_or("", |i| key_label(&i.key)));
        let scope = JobScope::new(&session, &bucket, [], []);
        let claims = self.claims.clone();
        self.start(JobKind::Download, title, scope, move |job, slots| {
            download_items(session, job, slots, claims, bucket, items, dest_dir)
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
        let claims = self.claims.clone();
        self.start(JobKind::Open, title, scope, move |job, slots| async move {
            let dir = cache_dir.join(job.id.to_string());
            crate::paths::create_private_dir(&dir).map_err(|e| Error::io("create", &dir, &e))?;
            download_items(session, job, slots, claims, bucket, vec![item], dir).await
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
            let (roots, files) =
                plan_downloads(&session, &job, &this.claims, &bucket, &items, &dir, drag_out::check_size).await?;
            let (roots, _claimed): (Vec<_>, Vec<_>) = roots.into_iter().unzip();
            let folders = items.iter().map(RemoteItem::is_folder);
            this.drag_folders.set_items(job.id, roots.into_iter().zip(folders).collect());
            fetch_files(session, job, slots, this.claims.clone(), bucket, files).await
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
            job.count(keys.len() as u64, 0);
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
        let claims = self.claims.clone();
        self.start(JobKind::Rename, title, scope, move |job, _slots| async move {
            move_one(&session, &job, &claims, &bucket, &from, &to.key).await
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
        let claims = self.claims.clone();
        self.start(JobKind::Move, title, scope, move |job, _slots| async move {
            for from in &items {
                job.check_cancelled()?;
                if from.is_in(&dest) {
                    continue;
                }
                let (failed_before, total_before) = (job.items_failed.load(Relaxed), job.total());
                match move_one(&session, &job, &claims, &bucket, from, &from.moved_into(&dest)).await {
                    Ok(()) => {}
                    Err(e) if e.is_cancelled() => return Err(e),
                    // A folder whose objects failed already counted them.
                    Err(_) if job.items_failed.load(Relaxed) > failed_before => {}
                    Err(e) => {
                        // Refused before its objects were counted: it still counts as one.
                        if job.total() == total_before {
                            job.count(1, 0);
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
    /// `replace` allows overwriting objects and merging into folders. That
    /// covers what was there when the user was asked, so a name another job
    /// is writing to is refused either way.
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
        let claims = self.claims.clone();
        self.start(JobKind::Copy, title, scope, move |job, slots| async move {
            let (files, _claimed, refused) = plan_copy(&job, &claims, &route, &items, &folder, replace).await?;
            job.count(files.len() as u64 + refused, files.iter().map(|f| f.size).sum());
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

    /// Delete a bucket, after everything in it when `deletion` allows that.
    /// When any object can't be deleted, the bucket is kept.
    pub fn delete_bucket(self: &Arc<Self>, session: Arc<Session>, bucket: String, deletion: BucketDeletion) -> JobId {
        let title = format!("Delete bucket {bucket}");
        let scope = JobScope::new(&session, &bucket, [], [String::new()]);
        self.start(JobKind::DeleteBucket, title, scope, move |job, _slots| async move {
            let keys: Vec<String> = match deletion {
                // S3 refuses to delete a bucket that isn't empty, but some
                // compatible servers delete it with its objects. For those,
                // look again just before: only an object that arrives between
                // the two requests is still lost there.
                BucketDeletion::IfEmpty => {
                    if job.until_cancelled(session.has_objects(&bucket, "")).await? {
                        return Err(Error::bucket_not_empty());
                    }
                    Vec::new()
                }
                BucketDeletion::WithObjects => {
                    keys_below(&session, &job, &bucket, "").await?.into_iter().map(|(key, _)| key).collect()
                }
            };
            job.count(keys.len() as u64 + 1, 0);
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
    let mut token = None;
    loop {
        let (page, next) = session.keys_page(bucket, prefix, token).await?;
        job.check_cancelled()?;
        keys.extend(page);
        if next.is_none() {
            return Ok(keys);
        }
        token = next;
    }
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
async fn move_one(
    session: &Arc<Session>,
    job: &Arc<Job>,
    claims: &Claims,
    bucket: &str,
    from: &RemoteItem,
    to_key: &str,
) -> Result<()> {
    if from.contains(to_key) {
        return Err(Error::invalid("A folder can't be moved into itself"));
    }
    let _claimed = claims.object(session.connection_id(), bucket, to_key)?;
    if session.exists(bucket, to_key).await? {
        return Err(Error::invalid(format!("“{}” already exists", key_label(to_key))));
    }
    if !from.is_folder() {
        job.count(1, from.size);
        session.copy(bucket, &from.key, bucket, to_key, from.size, &job.cancel).await?;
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
    // A folder emptied since it was listed adds nothing: a move that found
    // nothing else yet goes on counting with its next item.
    if !keys.is_empty() {
        job.count(keys.len() as u64, keys.iter().map(|(_, size)| size).sum());
    }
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
                session.copy(&bucket, &key, &bucket, &target, size, &job.cancel).await?;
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

/// The objects a copy of `items` into `folder` is made of, the claims on
/// where they go, and how many items can't be copied; each of those is
/// recorded as one failure.
async fn plan_copy(
    job: &Job,
    claims: &Claims,
    route: &CopyRoute,
    items: &[RemoteItem],
    folder: &str,
    replace: bool,
) -> Result<(Vec<CopyFile>, Vec<Claim>, u64)> {
    let mut files = Vec::new();
    let mut claimed = Vec::new();
    let mut refused = 0;
    for item in items {
        job.check_cancelled()?;
        let planned: Result<Claim> = async {
            let (to, claim) = copy_target(claims, route, item, folder, replace).await?;
            if !item.is_folder() {
                files.push(CopyFile { from: item.key.clone(), to, size: item.size });
                return Ok(claim);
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
            Ok(claim)
        }
        .await;
        match planned {
            Ok(claim) => claimed.push(claim),
            Err(e) if e.is_cancelled() => return Err(e),
            Err(e) => {
                refused += 1;
                job.fail_item(key_label(&item.key), &e);
            }
        }
    }
    Ok((files, claimed, refused))
}

/// The key `item` is copied to in `folder`, claimed: its own name there, or a
/// free "(copy)" name when that is where it already is.
async fn copy_target(
    claims: &Claims,
    route: &CopyRoute,
    item: &RemoteItem,
    folder: &str,
    replace: bool,
) -> Result<(String, Claim)> {
    let name = key_label(&item.key);
    let claim = |key: &str| claims.object(route.dest.connection_id(), &route.bucket, key);
    if route.duplicates(item, folder) {
        let mut taken = HashSet::new();
        loop {
            let candidate = copy_name(name, item.is_folder(), &taken);
            let key = item.key_in(folder, &candidate);
            match claim(&key) {
                Ok(claimed) => {
                    if !route.dest.exists(&route.bucket, &key).await? {
                        return Ok((key, claimed));
                    }
                }
                Err(conflict) if conflict.around => return Err(conflict.into()),
                Err(_) => {}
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
    let claimed = claim(&to)?;
    if !replace && route.dest.exists(&route.bucket, &to).await? {
        return Err(Error::invalid(format!("“{name}” already exists")));
    }
    Ok((to, claimed))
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
        dest.copy(&route.source_bucket, &file.from, bucket, &file.to, file.size, &job.cancel).await?;
        job.bytes_done.fetch_add(file.size, Relaxed);
        return Ok(());
    }
    if is_placeholder(&file.from, file.size) {
        return dest.create_folder(bucket, &file.to).await;
    }
    let (body, metadata) =
        job.until_cancelled(route.source.get_with_metadata(&route.source_bucket, &file.from)).await?;
    // The size it was listed with can be old: too small, and the object would need more parts than S3 allows.
    let size = body.size_hint().1.unwrap_or(file.size);
    let mut reader = PartReader::new(body, size);
    let part = part_size(size) as usize;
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
    /// How much is still to come, as far as known.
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
    // Read before the counters: those of a job that has ended are final.
    let (status, until) = match &*job.state.lock().unwrap() {
        JobState::Running => (JobStatus::Running, Instant::now()),
        JobState::Cancelling => (JobStatus::Cancelling, Instant::now()),
        JobState::Ended { at, outcome } => (outcome.clone().into(), *at),
    };
    JobSnapshot {
        id: job.id,
        kind: job.kind,
        title: job.title.clone(),
        scope: job.scope.clone(),
        status,
        bytes_done: job.bytes_done.load(Relaxed),
        items_done: job.items_done.load(Relaxed),
        items_failed: job.items_failed.load(Relaxed),
        // Read after them: a move's total grows, and what is done must not exceed it.
        total: job.total(),
        failures: job.failures.lock().unwrap().clone(),
        elapsed: until.duration_since(job.started),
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
    /// When it was counted. Its turn may come much later.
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

/// Claim the keys `files` go to. A file whose key another job is writing to is
/// left out and recorded as a failure.
fn claim_uploads(
    claims: &Claims,
    session: &Session,
    job: &Job,
    bucket: &str,
    files: Vec<UploadFile>,
) -> Vec<(UploadFile, Claim)> {
    let claim = |file: UploadFile| match claims.upload(session.connection_id(), bucket, &file.key) {
        Ok(claim) => Some((file, claim)),
        Err(conflict) => {
            job.fail_item(&file.path.display().to_string(), &conflict.into());
            None
        }
    };
    files.into_iter().filter_map(claim).collect()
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
    let source = Arc::new(Source::open(&file.path).await?);
    let size = source.version.size;
    job.recount(file.size, size);
    if size <= SINGLE_PUT_LIMIT {
        return source.send(0, size, job, |body| session.put(bucket, &file.key, &metadata, body, size)).await;
    }

    let upload = Arc::new(session.start_multipart(bucket, &file.key, &metadata, &[]).await?);
    let mut tasks = JoinSet::new();
    let parts = async {
        let part = part_size(size);
        let count = size.div_ceil(part);
        let gate = Arc::new(Semaphore::new(PART_CONCURRENCY));
        for index in 0..count {
            let permit = job.permit(&gate).await?;
            let offset = index * part;
            let length = part.min(size - offset);
            let number = (index + 1) as i32;
            let (upload, job, source) = (upload.clone(), job.clone(), source.clone());
            tasks.spawn(async move {
                let part = source.send(offset, length, &job, |body| upload.upload_part(number, body, length)).await;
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
    // When one part failed, others may still be on their way. A part that arrives after the abort can stay on the
    // server, so they are stopped first.
    tasks.shutdown().await;
    let upload = Arc::into_inner(upload).expect("only the part tasks shared the upload");
    upload.finish(parts).await
}

/// A local file, as it was when its upload started. Everything sent of it is
/// read through this one handle, whatever takes its path meanwhile.
struct Source {
    path: PathBuf,
    file: std::fs::File,
    version: Version,
}

/// What tells that a file is still the same and has the same contents.
#[derive(Debug, PartialEq, Eq)]
struct Version {
    size: u64,
    modified: Option<SystemTime>,
    inode: u64,
}

impl Version {
    fn of(meta: &std::fs::Metadata) -> Self {
        Self { size: meta.len(), modified: meta.modified().ok(), inode: meta.ino() }
    }
}

impl Source {
    async fn open(path: &Path) -> Result<Self> {
        let path = path.to_owned();
        let open = move || {
            let error = |e| Error::io("read", &path, &e);
            // Looked at before it is opened: opening a pipe waits until somebody writes to it.
            if !std::fs::metadata(&path).map_err(error)?.is_file() {
                return Err(Error::io("read", &path, "it is no longer a file"));
            }
            let file = std::fs::File::open(&path).map_err(error)?;
            let version = Version::of(&file.metadata().map_err(error)?);
            Ok(Self { path, file, version })
        };
        tokio::task::spawn_blocking(open).await?
    }

    /// Make `request` with `length` bytes of the file from `offset`, counting
    /// what is sent into the job's progress. The body is re-readable for
    /// retries, and breaks off when the file is no longer as it was.
    async fn send<T, Fut>(
        self: &Arc<Self>,
        offset: u64,
        length: u64,
        job: &Arc<Job>,
        request: impl FnOnce(ByteStream) -> Fut,
    ) -> Result<T>
    where
        Fut: Future<Output = Result<T>>,
    {
        let failure = Arc::new(Mutex::new(None));
        let (source, failed) = (self.clone(), failure.clone());
        let body = SdkBody::retryable(move || {
            // What broke off an earlier attempt says nothing about this one.
            *failed.lock().unwrap() = None;
            let body =
                SourceBody { source: source.clone(), offset, left: length, piece: None, failure: failed.clone() };
            SdkBody::from_body_1_x(body)
        });
        let sent = async {
            // A request whose body broke off fails too, but its error may not say why: over HTTP/2 it never does.
            request(counted(ByteStream::new(body), job))
                .await
                .map_err(|error| failure.lock().unwrap().take().unwrap_or(error))
        };
        job.until_cancelled(sent).await
    }

    /// The next bytes from `offset`, where `left` are still to be sent. The
    /// last piece is only handed out when the file is still as it was, so a
    /// request only gets complete when all it sent is of one version. In
    /// parts, the last of these checks comes after everything was read, so it
    /// covers the whole file.
    fn piece(&self, offset: u64, left: u64) -> Result<Bytes> {
        let mut piece = vec![0; left.min(READ_BUFFER as u64) as usize];
        let read = self.file.read_exact_at(&mut piece, offset);
        if read.is_err() || piece.len() as u64 == left {
            self.check()?;
        }
        read.map_err(|e| Error::io("read", &self.path, &e))?;
        Ok(piece.into())
    }

    /// Fails when the file is no longer as it was.
    fn check(&self) -> Result<()> {
        match std::fs::metadata(&self.path) {
            Ok(now) if Version::of(&now) == self.version => Ok(()),
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(Error::io("read", &self.path, &e)),
            _ => Err(Error::new(ErrorKind::Local, "The file was changed while it was being uploaded. Try again")),
        }
    }
}

/// Contents of a [`Source`] on their way out.
struct SourceBody {
    source: Arc<Source>,
    offset: u64,
    left: u64,
    /// The next piece, while it is read.
    piece: Option<JoinHandle<Result<Bytes>>>,
    /// Where to leave the reason when the contents break off.
    failure: Arc<Mutex<Option<Error>>>,
}

impl Body for SourceBody {
    type Data = Bytes;
    type Error = Error;

    fn poll_frame(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Result<Frame<Bytes>>>> {
        let this = &mut *self;
        if this.left == 0 {
            return Poll::Ready(None);
        }
        let reading = this.piece.get_or_insert_with(|| {
            let (source, offset, left) = (this.source.clone(), this.offset, this.left);
            tokio::task::spawn_blocking(move || source.piece(offset, left))
        });
        let piece = ready!(Pin::new(reading).poll(cx)).unwrap_or_else(|e| Err(e.into()));
        this.piece = None;
        match &piece {
            Ok(piece) => {
                this.offset += piece.len() as u64;
                this.left -= piece.len() as u64;
            }
            Err(error) => *this.failure.lock().unwrap() = Some(error.clone()),
        }
        Poll::Ready(Some(piece.map(Frame::data)))
    }

    fn is_end_stream(&self) -> bool {
        self.left == 0
    }

    fn size_hint(&self) -> SizeHint {
        SizeHint::with_exact(self.left)
    }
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
    claims: Claims,
    bucket: String,
    items: Vec<RemoteItem>,
    dest_dir: PathBuf,
) -> Result<()> {
    let (_claimed, files) = plan_downloads(&session, &job, &claims, &bucket, &items, &dest_dir, |_, _| Ok(())).await?;
    let output = match (items.as_slice(), files.as_slice()) {
        ([only], [file]) if !only.is_folder() => file.path.clone(),
        _ => dest_dir,
    };
    *job.output_path.lock().unwrap() = Some(output);
    fetch_files(session, job, slots, claims, bucket, files).await
}

/// Where each of `items` goes under `dest_dir`, in their order and claimed,
/// and every file to fetch for them. `admit` is told the files and bytes found
/// so far and can refuse to go on.
async fn plan_downloads(
    session: &Session,
    job: &Job,
    claims: &Claims,
    bucket: &str,
    items: &[RemoteItem],
    dest_dir: &Path,
    admit: fn(u64, u64) -> Result<()>,
) -> Result<(Vec<(PathBuf, Claim)>, Vec<DownloadFile>)> {
    tokio::fs::create_dir_all(dest_dir).await.map_err(|e| Error::io("create", dest_dir, &e))?;

    let mut roots = Vec::with_capacity(items.len());
    let mut files = Vec::new();
    let mut bytes = 0u64;
    for item in items {
        job.check_cancelled()?;
        let (root, claim) = unique_path(claims, dest_dir, key_label(&item.key), |path| path.exists());
        if item.is_folder() {
            tokio::fs::create_dir_all(&root).await.map_err(|e| Error::io("create", &root, &e))?;
            let mut token = None;
            loop {
                let page = session.in_time(session.keys_page(bucket, &item.key, token));
                let (keys, next) = job.until_cancelled(page).await?;
                for (key, size) in keys {
                    if let Some(relative) = safe_relative_path(&key[item.key.len()..]) {
                        bytes += size;
                        files.push(DownloadFile { path: root.join(relative), key, size });
                    }
                }
                admit(files.len() as u64, bytes)?;
                if next.is_none() {
                    break;
                }
                token = next;
            }
        } else {
            bytes += item.size;
            files.push(DownloadFile { key: item.key.clone(), size: item.size, path: root.clone() });
            admit(files.len() as u64, bytes)?;
        }
        roots.push((root, claim));
    }
    Ok((roots, files))
}

/// Download `files` as the job's work, counting them into it.
async fn fetch_files(
    session: Arc<Session>,
    job: Arc<Job>,
    slots: Arc<Semaphore>,
    claims: Claims,
    bucket: String,
    files: Vec<DownloadFile>,
) -> Result<()> {
    job.count(files.len() as u64, files.iter().map(|f| f.size).sum());
    run_each(
        &job,
        slots,
        files,
        |file| file.key.clone(),
        |file| {
            let (session, job, claims, bucket) = (session.clone(), job.clone(), claims.clone(), bucket.clone());
            async move { download_file(&session, &job, &claims, &bucket, &file).await }
        },
    )
    .await
}

async fn download_file(session: &Session, job: &Job, claims: &Claims, bucket: &str, file: &DownloadFile) -> Result<()> {
    job.check_cancelled()?;
    if is_placeholder(&file.key, file.size) {
        return tokio::fs::create_dir_all(&file.path).await.map_err(|e| Error::io("create", &file.path, &e));
    }
    let folder = file.path.parent().unwrap_or(Path::new(""));
    tokio::fs::create_dir_all(folder).await.map_err(|e| Error::io("create", folder, &e))?;
    let mut body = session.get(bucket, &file.key).await?;
    let name = format!("{}.bucky-part", file_label(&file.path));
    let (partial, _claimed) = unique_path(claims, folder, &name, |_| false);
    // One left behind by an earlier run goes. Writing over it instead could
    // reach a finished download that it is still a link to, see `save_as`.
    let _ = tokio::fs::remove_file(&partial).await;
    let result = async {
        let handle = tokio::fs::File::create(&partial).await.map_err(|e| Error::io("write", &partial, &e))?;
        let mut writer = tokio::io::BufWriter::with_capacity(WRITE_BUFFER, handle);
        while let Some(chunk) = job.until_cancelled(async { Ok(body.next().await) }).await? {
            let chunk = chunk.map_err(|e| Error::new(ErrorKind::Network, format!("The download broke off: {e}")))?;
            writer.write_all(&chunk).await.map_err(|e| Error::io("write", &partial, &e))?;
            job.bytes_done.fetch_add(chunk.len() as u64, Relaxed);
        }
        writer.flush().await.map_err(|e| Error::io("write", &partial, &e))?;
        let (from, to) = (partial.clone(), file.path.clone());
        tokio::task::spawn_blocking(move || save_as(&from, &to)).await?.map_err(|e| Error::io("save", &file.path, &e))
    }
    .await;
    match result {
        Ok(saved) => {
            let mut output = job.output_path.lock().unwrap();
            if saved != file.path && output.as_ref() == Some(&file.path) {
                *output = Some(saved);
            }
            Ok(())
        }
        Err(e) => {
            let _ = tokio::fs::remove_file(&partial).await;
            Err(e)
        }
    }
}

/// Move the finished file `partial` to `path`, or to the next free name when
/// something took that one since it was chosen; returns where it went. A
/// rename would replace what is there, a hard link never does.
fn save_as(partial: &Path, path: &Path) -> std::io::Result<PathBuf> {
    let taken = |e: &std::io::Error| e.kind() == std::io::ErrorKind::AlreadyExists;
    for name in numbered(&file_label(path)) {
        let target = path.with_file_name(name);
        let saved = match std::fs::hard_link(partial, &target) {
            Ok(()) => {
                let _ = std::fs::remove_file(partial);
                Ok(())
            }
            Err(e) if taken(&e) => Err(e),
            Err(_) => rename_to_free(partial, &target),
        };
        match saved {
            Ok(()) => return Ok(target),
            Err(e) if taken(&e) => {}
            Err(e) => return Err(e),
        }
    }
    unreachable!("there is always another number")
}

/// Rename `partial` to `target` unless something is there, on a file system
/// without hard links. An empty file, which can only be created where there is
/// nothing, holds the name for it. Where that can't be created or replaced
/// either, all that is left is to look first.
fn rename_to_free(partial: &Path, target: &Path) -> std::io::Result<()> {
    match std::fs::File::create_new(target).map(drop) {
        Ok(()) => {
            if std::fs::rename(partial, target).is_ok() {
                return Ok(());
            }
            std::fs::remove_file(target)?;
        }
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => return Err(e),
        Err(_) => {}
    }
    if target.symlink_metadata().is_ok() {
        return Err(std::io::ErrorKind::AlreadyExists.into());
    }
    std::fs::rename(partial, target)
}

/// `dir/name`, or `dir/name (1).ext` and so on when that is `taken` or a
/// running job has claimed it. The claim is on the folder's real path, so that
/// a symlink to it is not another folder.
fn unique_path(claims: &Claims, dir: &Path, name: &str, taken: impl Fn(&Path) -> bool) -> (PathBuf, Claim) {
    let real = dir.canonicalize().unwrap_or_else(|_| dir.to_owned());
    numbered(&sanitize_component(name))
        .find_map(|name| {
            let claim = claims.path(real.join(&name))?;
            let path = dir.join(name);
            (!taken(&path)).then_some((path, claim))
        })
        .expect("there is always another number")
}

/// `name`, `name (1).ext`, `name (2).ext` and so on.
fn numbered(name: &str) -> impl Iterator<Item = String> {
    let (stem, ext) = split_extension(name);
    std::iter::once(name.to_owned()).chain((1u32..).map(move |n| format!("{stem} ({n}){ext}")))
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
        let (claims, mut held) = (Claims::default(), Vec::new());
        let mut unique = |dir: &Path, name: &str| {
            let (path, claim) = unique_path(&claims, dir, name, |path| path.exists());
            held.push(claim);
            path
        };
        assert_eq!(unique(dir.path(), "a.txt"), dir.path().join("a (1).txt"));
        assert_eq!(unique(dir.path(), "a.txt"), dir.path().join("a (2).txt"));
        assert_eq!(unique(dir.path(), "folder"), dir.path().join("folder"));
        assert_eq!(unique(dir.path(), "folder"), dir.path().join("folder (1)"));
        assert_eq!(unique(dir.path(), ".hidden"), dir.path().join(".hidden"));
        assert_eq!(unique(dir.path(), ".."), dir.path().join("_"));
        #[cfg(unix)]
        {
            let links = tempfile::tempdir().unwrap();
            let link = links.path().join("link");
            std::os::unix::fs::symlink(dir.path(), &link).unwrap();
            assert_eq!(unique(&link, "folder"), link.join("folder (2)"), "the same folder by another path");
        }
    }

    #[test]
    fn a_finished_download_replaces_nothing() {
        let dir = tempfile::tempdir().unwrap();
        let (partial, wanted) = (dir.path().join("a.txt.bucky-part"), dir.path().join("a.txt"));
        for (contents, name) in [("one", "a.txt"), ("two", "a (1).txt"), ("three", "a (2).txt")] {
            std::fs::write(&partial, contents).unwrap();
            assert_eq!(save_as(&partial, &wanted).unwrap(), dir.path().join(name));
            assert_eq!(std::fs::read_to_string(dir.path().join(name)).unwrap(), contents);
            assert!(!partial.exists());
        }
        assert_eq!(std::fs::read_to_string(wanted).unwrap(), "one");
        // A download that can't be saved leaves no empty file in its place.
        let missing = dir.path().join("b.txt");
        assert!(save_as(&partial, &missing).is_err());
        assert!(!missing.exists());

        // The same where the file system has no hard links.
        std::fs::write(&partial, "four").unwrap();
        let refused = rename_to_free(&partial, &dir.path().join("a.txt")).unwrap_err();
        assert_eq!(refused.kind(), std::io::ErrorKind::AlreadyExists);
        assert_eq!(std::fs::read_to_string(dir.path().join("a.txt")).unwrap(), "one");
        rename_to_free(&partial, &missing).unwrap();
        assert_eq!(std::fs::read_to_string(&missing).unwrap(), "four");
        assert!(!partial.exists());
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

    fn source_of(path: &Path) -> Result<Arc<Source>> {
        crate::runtime().block_on(Source::open(path)).map(Arc::new)
    }

    #[test]
    fn what_is_sent_of_a_file_that_changes_meanwhile_never_gets_complete() {
        const SIZE: u64 = 3 * READ_BUFFER as u64;
        type Change = fn(&Path);

        fn write(path: &Path, size: u64) {
            std::fs::write(path, vec![1; size as usize]).unwrap();
        }
        fn modified(path: &Path) -> SystemTime {
            std::fs::metadata(path).unwrap().modified().unwrap()
        }
        fn set_modified(path: &Path, time: SystemTime) {
            std::fs::File::options().write(true).open(path).unwrap().set_modified(time).unwrap();
        }

        let changes: [(&str, Change); 7] = [
            ("nothing", |_| {}),
            ("grown, with its old time", |path| {
                let time = modified(path);
                write(path, SIZE + 1);
                set_modified(path, time);
            }),
            ("shrunk", |path| write(path, SIZE / 2)),
            ("rewritten in the same size", |path| {
                write(path, SIZE);
                set_modified(path, SystemTime::now() + Duration::from_secs(1));
            }),
            ("replaced by one of the same size and time", |path| {
                let new = path.with_extension("new");
                write(&new, SIZE);
                set_modified(&new, modified(path));
                std::fs::rename(new, path).unwrap();
            }),
            ("deleted", |path| std::fs::remove_file(path).unwrap()),
            ("replaced by a folder", |path| {
                std::fs::remove_file(path).unwrap();
                std::fs::create_dir(path).unwrap();
            }),
        ];
        let dir = tempfile::tempdir().unwrap();
        for (n, (name, change)) in changes.into_iter().enumerate() {
            let path = dir.path().join(n.to_string());
            write(&path, SIZE);
            // Uploaded through a symlink, which is followed.
            let link = path.with_extension("link");
            std::os::unix::fs::symlink(&path, &link).unwrap();
            let (source, job) = (source_of(&link).unwrap(), Arc::new(job()));
            // Like a request over HTTP/2, this one doesn't say what broke off its body.
            let send = |change: Option<Change>| {
                let path = path.clone();
                let request = async move |mut body: ByteStream| {
                    let (mut sent, mut change) = (0, change);
                    while let Some(piece) = body.next().await {
                        sent += piece.map_err(|_| Error::invalid("broken off"))?.len() as u64;
                        change.take().into_iter().for_each(|change| change(&path));
                    }
                    assert_eq!(sent, SIZE, "{name}");
                    Ok(())
                };
                let sent = crate::runtime().block_on(source.send(0, SIZE, &job, request));
                sent.map_err(|e| e.message().to_owned())
            };
            // One that has sent a piece when the file changes, and one that starts after that.
            let results = [send(Some(change)), send(None)];
            for result in results {
                if n == 0 {
                    assert_eq!(result, Ok(()), "{name}");
                } else {
                    assert!(result.unwrap_err().contains("was changed while"), "{name}");
                }
            }
        }
    }

    #[test]
    fn a_file_whose_path_was_away_meanwhile_is_sent_and_not_what_was_there() {
        let dir = tempfile::tempdir().unwrap();
        let (path, away, other) = (dir.path().join("file"), dir.path().join("away"), dir.path().join("other"));
        let contents = vec![1; 3 * READ_BUFFER];
        std::fs::write(&path, &contents).unwrap();
        std::fs::write(&other, vec![2; 3 * READ_BUFFER]).unwrap();
        let source = source_of(&path).unwrap();
        let request = async |body: ByteStream| {
            let body = body.into_inner();
            std::fs::rename(&path, &away).unwrap();
            std::fs::rename(&other, &path).unwrap();
            let attempt = || ByteStream::new(body.try_clone().unwrap());
            assert!(attempt().collect().await.is_err(), "it ends while the other file is there");
            let mut second = attempt();
            let first = second.next().await.unwrap().unwrap();
            std::fs::rename(&away, &path).unwrap();
            let rest = second.collect().await.unwrap().into_bytes();
            assert!([first, rest].concat() == contents);
            // What broke off the first attempt is not why the second is refused.
            Err::<(), _>(Error::invalid("refused"))
        };
        let failed = crate::runtime().block_on(source.send(0, contents.len() as u64, &Arc::new(job()), request));
        assert_eq!(failed.unwrap_err().message(), "refused");
    }

    #[test]
    fn a_pipe_in_place_of_a_file_is_not_waited_for() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("pipe");
        assert!(std::process::Command::new("mkfifo").arg(&path).status().unwrap().success());
        let opened = async { tokio::time::timeout(Duration::from_secs(5), Source::open(&path)).await };
        assert!(crate::runtime().block_on(opened).expect("an answer at once").is_err());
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
        let claims = Claims::default();
        let claim = |route: &CopyRoute, item: &RemoteItem, folder: &str| {
            crate::runtime().block_on(copy_target(&claims, route, item, folder, true))
        };
        let target = |route: &CopyRoute, item: &RemoteItem, folder: &str| {
            claim(route, item, folder).map(|(key, _)| key).map_err(|e| e.message().to_owned())
        };
        let same = route(&here, "b");
        let folder = RemoteItem { key: "a/b/".into(), size: 0 };
        assert_eq!(target(&same, &folder, "x/"), Ok("x/b/".into()));
        assert!(target(&same, &folder, "a/b/").is_err(), "into itself");
        assert!(target(&same, &folder, "a/b/c/").is_err(), "into a folder of its own");
        let inner = RemoteItem { key: "a/a/".into(), size: 0 };
        assert!(target(&same, &inner, "").is_err(), "over the folder it is in");
        // An object named like the folder it is in is no such case.
        let file = RemoteItem { key: "ab/ab".into(), size: 1 };
        assert_eq!(target(&same, &file, ""), Ok("ab".into()));

        // In another bucket or on another connection, the same keys are other objects.
        assert_eq!(target(&route(&here, "other"), &folder, "a/b/"), Ok("a/b/b/".into()));
        let there = session(&Connection::new("there", Provider::Custom));
        assert_eq!(target(&route(&there, "b"), &folder, "a/b/"), Ok("a/b/b/".into()));

        // Two items of one name can't both land in the folder, whether of one job or of two.
        let _claimed = claim(&same, &folder, "x/").unwrap();
        assert!(target(&same, &folder, "x/").is_err());
        // Nor is there a free name for a duplicate in a folder that is still arriving.
        let arriving = RemoteItem { key: "x/b/c.txt".into(), size: 1 };
        assert!(target(&same, &arriving, "x/b/").unwrap_err().contains("“b”"));
    }

    #[test]
    fn moves_and_uploads_leave_a_name_another_job_writes_alone() {
        let (claims, session, job) = (Claims::default(), offline_session(), Arc::new(job()));
        let moving = claims.object(session.connection_id(), "b", "in/same.txt").unwrap();
        // Refused by the claim, before the provider, which can't be reached here, is asked.
        let from = RemoteItem { key: "in/x.txt".into(), size: 1 };
        let refused = crate::runtime().block_on(move_one(&session, &job, &claims, "b", &from, "in/same.txt"));
        assert_eq!(refused.unwrap_err().kind(), ErrorKind::Invalid);

        let upload = |keys: &[&str]| {
            let file = |key: &&str| UploadFile { path: "/local".into(), key: (*key).into(), size: 1 };
            let files = claim_uploads(&claims, &session, &job, "b", keys.iter().map(file).collect());
            files.into_iter().map(|(file, claim)| (file.key, claim)).unzip::<_, _, Vec<_>, Vec<_>>()
        };
        let (kept, uploading) = upload(&["in/photos/1.jpg", "in/photos/2/3.jpg", "in/same.txt", "in/z.txt"]);
        assert_eq!(kept, ["in/photos/1.jpg", "in/photos/2/3.jpg", "in/z.txt"]);
        assert_eq!(job.items_failed.load(Relaxed), 1);
        // While it runs, other jobs can work in the uploaded folder, but not replace the folder.
        let free = |key: &str| claims.object(session.connection_id(), "b", key).is_ok();
        assert!(free("in/photos/new.jpg") && free("in/photos/2/new.jpg"));
        assert!(!free("in/photos/") && !free("in/photos/2/3.jpg"));
        drop((moving, uploading));
        assert_eq!(upload(&["in/same.txt"]).0, ["in/same.txt"]);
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

    /// A session whose endpoint is never asked anything.
    fn offline_session() -> Arc<Session> {
        let credentials =
            Credentials { access_key_id: "key".into(), secret_access_key: "secret".into(), session_token: None };
        Arc::new(Session::new(&Connection::new("test", Provider::Custom), credentials).unwrap())
    }

    fn job() -> Job {
        let scope = JobScope { connection_id: "c".into(), bucket: "b".into(), prefixes: Vec::new(), trees: Vec::new() };
        Job::new(1, JobKind::Move, "Move 3 items".into(), scope)
    }

    #[test]
    fn a_job_ends_by_what_failed_unless_it_was_cancelled() {
        let refused = || Error::new(ErrorKind::Service, "refused");
        let failed = Outcome::Failed("refused".into());

        let some = job();
        some.count(2, 10);
        assert_eq!(some.outcome(Ok(())), Outcome::Done);
        some.fail_item("a", &refused());
        assert_eq!(some.outcome(Ok(())), Outcome::Partial);
        some.fail_item("b", &refused());
        assert_eq!(some.outcome(Ok(())), failed, "every item failed: why the first one did");

        let stopped = job();
        assert_eq!(stopped.outcome(Err(refused())), failed);
        assert_eq!(stopped.outcome(Err(Error::cancelled())), Outcome::Cancelled);
        // Stopping a job can make a request fail in another way first.
        stopped.stop();
        assert_eq!(stopped.outcome(Err(refused())), Outcome::Cancelled);
    }

    #[test]
    fn a_job_told_to_stop_is_cancelling_until_its_work_ends() {
        let transfers = Transfers::new(1);
        // Work held up by a request that can't be broken off.
        let held = |result: Result<()>| {
            let (answer, answered) = tokio::sync::oneshot::channel::<()>();
            let id = transfers.start(JobKind::Rename, "Rename a to b".into(), job().scope, |_, _| async move {
                let _ = answered.await;
                result
            });
            (id, answer)
        };
        let status = |id| transfers.snapshot(id).unwrap().status;
        for (result, end) in [(Err(Error::cancelled()), JobStatus::Cancelled), (Ok(()), JobStatus::Done)] {
            let (id, answer) = held(result);
            assert_eq!((status(id), transfers.drag_state(id)), (JobStatus::Running, DragState::Downloading));
            transfers.cancel(id);
            assert_eq!(status(id), JobStatus::Cancelling);
            assert_eq!(transfers.drag_state(id), DragState::Gone, "its files will never be offered");
            transfers.clear_finished();
            transfers.dismiss(id);
            assert!(transfers.has_running(), "it still runs, and stays on the list");
            answer.send(()).unwrap();
            while transfers.has_running() {
                std::thread::sleep(Duration::from_millis(1));
            }
            assert_eq!(status(id), end);
            transfers.cancel(id);
            assert_eq!(status(id), end, "too late to cancel");
        }
    }

    #[test]
    fn a_job_that_found_nothing_is_not_still_counting() {
        let job = job();
        assert_eq!(snapshot(&job).fraction(), None);
        job.count(0, 0);
        assert_eq!(snapshot(&job).fraction(), Some(1.0));

        // A move adds to its total as it goes. Empty objects are counted by number.
        job.count(4, 0);
        job.items_done.store(1, Relaxed);
        assert_eq!(snapshot(&job).fraction(), Some(0.25));
        job.count(1, 100);
        job.bytes_done.store(50, Relaxed);
        assert_eq!(snapshot(&job).fraction(), Some(0.5));
        assert_eq!(job.total(), Total::Counted { items: 5, bytes: 100 });
    }

    /// A session on a server that holds nothing: every listing is empty.
    fn empty_session() -> Arc<Session> {
        use std::io::{Read, Write};

        let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let mut connection = Connection::new("empty", Provider::Custom);
        connection.endpoint = format!("http://{}", server.local_addr().unwrap());
        connection.path_style = true;
        std::thread::spawn(move || {
            for client in server.incoming() {
                let mut client = client.unwrap();
                let _ = client.read(&mut [0; 8192]);
                let _ = client.write_all(
                    b"HTTP/1.1 200 OK\r\nconnection: close\r\ncontent-length: 19\r\n\r\n<ListBucketResult/>",
                );
            }
        });
        let credentials =
            Credentials { access_key_id: "key".into(), secret_access_key: "secret".into(), session_token: None };
        Arc::new(Session::new(&connection, credentials).unwrap())
    }

    #[test]
    fn a_move_counts_refused_items_but_not_folders_emptied_elsewhere() {
        let transfers = Transfers::new(1);
        let session = empty_session();
        let moved = |folder: &str| {
            let items = vec![RemoteItem { key: folder.into(), size: 0 }];
            let id = transfers.move_items(session.clone(), "bucket".into(), items, "a/b/".into());
            while transfers.has_running() {
                std::thread::sleep(Duration::from_millis(1));
            }
            let job = transfers.snapshot(id).unwrap();
            (job.status.clone(), job.total)
        };
        assert_eq!(moved("gone/"), (JobStatus::Done, Total::Counting));
        let (status, total) = moved("a/");
        assert!(matches!(status, JobStatus::Failed(_)), "into itself");
        assert_eq!(total, Total::Counted { items: 1, bytes: 0 });
    }

    #[test]
    fn whoever_sees_a_job_ended_can_take_it_even_after_clearing_the_list() {
        let transfers = Transfers::new(1);
        let session = offline_session();
        for clear in [false, true] {
            // While finished jobs can't be handed over, none is seen to have ended.
            let handover = transfers.finished.lock().unwrap();
            let id = transfers.delete(session.clone(), "bucket".into(), Vec::new());
            std::thread::sleep(Duration::from_millis(50));
            assert!(transfers.has_running());
            drop(handover);
            while transfers.has_running() {
                std::thread::sleep(Duration::from_millis(1));
            }
            if clear {
                transfers.clear_finished();
                assert!(transfers.snapshots().is_empty());
            }
            let taken = transfers.take_finished();
            assert_eq!(taken.iter().map(|job| job.id).collect::<Vec<_>>(), [id]);
            assert_eq!((&taken[0].status, taken[0].total), (&JobStatus::Done, Total::Counted { items: 0, bytes: 0 }));
            if !clear {
                assert_eq!(transfers.snapshot(id).unwrap().elapsed, taken[0].elapsed, "the clock stopped");
            }
            assert!(transfers.take_finished().is_empty(), "announced once");
        }
    }

    /// How [`MultipartServer`] treats a request.
    enum Treat {
        Take,
        Refuse,
        /// Do what is asked, then answer that it was refused.
        TakeButRefuse,
        /// Never answer.
        Hold,
        /// Take it, once somebody else has replaced the object with one of this size.
        Replace(u64),
    }

    /// How a [`MultipartServer`] tells one version of its object from another, besides the size.
    #[derive(Clone, Copy, PartialEq, Debug)]
    enum Marks {
        /// By the ETag. All versions are of the same second.
        Etag,
        /// By the date. Objects have no ETag.
        Date,
        /// Not at all: no ETag, and all versions are of the same second.
        Nothing,
    }

    /// The object a [`MultipartServer`] has under every name but `new`, and what was made of it.
    #[derive(Default)]
    struct Original {
        size: u64,
        version: u32,
        deleted: bool,
        /// The bytes copied so far, as version, start and end; those that follow on each other are one entry.
        copying: Vec<(u32, u64, u64)>,
        /// The same for the finished copy.
        copy: Vec<(u32, u64, u64)>,
        /// The headers the last multipart upload was started with.
        headers: std::collections::HashMap<String, String>,
        /// The length of the last part that was sent rather than copied.
        part_length: u64,
    }

    impl Original {
        fn replace(&mut self, size: u64) {
            self.size = size;
            self.version += 1;
        }
    }

    const GIB: u64 = 1024 * 1024 * 1024;
    /// The size of an object that is copied in parts.
    const TOO_LARGE: u64 = 6 * GIB;

    /// A local endpoint that takes one object at a time, in parts.
    struct MultipartServer {
        session: Arc<Session>,
        /// Whether an upload was started and neither completed nor aborted.
        open: Arc<AtomicBool>,
        stored: Arc<AtomicBool>,
        original: Arc<Mutex<Original>>,
        /// Hears of each request that is held.
        held: std::sync::mpsc::Receiver<()>,
    }

    impl MultipartServer {
        /// `treat` gets the request line, such as `PUT /bucket/key?partNumber=1&uploadId=u HTTP/1.1`.
        fn start(treat: impl Fn(&str) -> Treat + Send + Sync + 'static) -> Self {
            Self::start_with(Marks::Etag, treat)
        }

        fn start_with(marks: Marks, treat: impl Fn(&str) -> Treat + Send + Sync + 'static) -> Self {
            use std::io::{BufRead, BufReader, Read, Write};

            let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
            let mut connection = Connection::new("test", Provider::Custom);
            connection.endpoint = format!("http://{}", listener.local_addr().unwrap());
            connection.path_style = true;
            let credentials =
                Credentials { access_key_id: "key".into(), secret_access_key: "secret".into(), session_token: None };
            let session = Arc::new(Session::new(&connection, credentials).unwrap());
            let (open, stored) = (Arc::new(AtomicBool::new(false)), Arc::new(AtomicBool::new(false)));
            let (hold, held) = std::sync::mpsc::channel();
            let original = Arc::new(Mutex::new(Original { size: TOO_LARGE, version: 1, ..Original::default() }));
            let server = Self { session, open: open.clone(), stored: stored.clone(), original: original.clone(), held };

            let handle = move |stream: std::net::TcpStream| -> std::io::Result<()> {
                let mut reader = BufReader::new(&stream);
                let mut request = String::new();
                reader.read_line(&mut request)?;
                let mut headers = std::collections::HashMap::new();
                loop {
                    let mut line = String::new();
                    if reader.read_line(&mut line)? <= 2 {
                        break;
                    }
                    if let Some((name, value)) = line.split_once(':') {
                        headers.insert(name.to_ascii_lowercase(), value.trim().to_owned());
                    }
                }
                let length = headers.get("content-length").map_or(0, |length| length.parse().unwrap());
                std::io::copy(&mut reader.take(length), &mut std::io::sink())?;
                let treat = treat(&request);
                if matches!(treat, Treat::Hold) {
                    let _ = hold.send(());
                    loop {
                        std::thread::park();
                    }
                }
                let (mut status, mut body) = ("200 OK", "<CopyPartResult/>");
                let mut original = original.lock().unwrap();
                if let Treat::Replace(size) = treat {
                    original.replace(size);
                }
                let (size, version) = (original.size, original.version);
                let (etag, second) = match marks {
                    Marks::Etag => (format!("etag: \"v{version}\"\r\n"), 0),
                    Marks::Date => (String::new(), version),
                    Marks::Nothing => (String::new(), 0),
                };
                if !matches!(treat, Treat::Refuse) {
                    if let Some(range) = headers.get("x-amz-copy-source-range") {
                        let (start, end) = range.strip_prefix("bytes=").unwrap().split_once('-').unwrap();
                        let (start, end) = (start.parse().unwrap(), end.parse::<u64>().unwrap() + 1);
                        if end > size {
                            (status, body) = ("416 Range Not Satisfiable", "<Error><Code>InvalidRange</Code></Error>");
                        } else {
                            match original.copying.last_mut() {
                                Some(last) if (last.0, last.2) == (version, start) => last.2 = end,
                                _ => original.copying.push((version, start, end)),
                            }
                        }
                    } else if headers.contains_key("x-amz-copy-source") {
                        original.copy = vec![(version, 0, size)];
                        body = "<CopyObjectResult/>";
                    } else if request.starts_with("PUT") && request.contains("partNumber=") {
                        original.part_length = length;
                    } else if request.starts_with("POST") && request.contains("?delete") {
                        original.deleted = true;
                        body = "<DeleteResult/>";
                    } else if request.starts_with("POST") && request.contains("?uploads") {
                        open.store(true, Relaxed);
                        original.headers = headers;
                        body = "<InitiateMultipartUploadResult><UploadId>u</UploadId></InitiateMultipartUploadResult>";
                    } else if request.starts_with("POST") {
                        stored.store(open.swap(false, Relaxed), Relaxed);
                        original.copy = std::mem::take(&mut original.copying);
                        body = "<CompleteMultipartUploadResult/>";
                    } else if request.starts_with("DELETE") && !open.swap(false, Relaxed) {
                        (status, body) = ("404 Not Found", "<Error><Code>NoSuchUpload</Code></Error>");
                    } else if request.starts_with("HEAD") && request.contains("/new") {
                        (status, body) = ("404 Not Found", "");
                    } else if request.contains("list-type") {
                        body = if request.contains("prefix=new") {
                            "<ListBucketResult/>"
                        } else {
                            "<ListBucketResult><Contents><Key>old/big.bin</Key><Size>6442450944</Size></Contents>\
                             </ListBucketResult>"
                        };
                    } else if request.contains("?tagging") {
                        body = "<Tagging><TagSet><Tag><Key>env</Key><Value>test</Value></Tag></TagSet></Tagging>";
                    } else if request.contains("?acl") {
                        (status, body) = ("501 Not Implemented", "<Error><Code>NotImplemented</Code></Error>");
                    } else if request.starts_with("GET") {
                        write!(&stream, "HTTP/1.1 200 OK\r\ncontent-length: {size}\r\n\r\n")?;
                        drop(original);
                        std::io::copy(&mut std::io::repeat(0).take(size), &mut &stream)?;
                        return Ok(());
                    }
                }
                drop(original);
                if matches!(treat, Treat::Refuse | Treat::TakeButRefuse) {
                    (status, body) = ("403 Forbidden", "<Error><Code>AccessDenied</Code></Error>");
                }
                let head = request.starts_with("HEAD");
                let (length, body) = if head { (size, "") } else { (body.len() as u64, body) };
                write!(
                    &stream,
                    "HTTP/1.1 {status}\r\n{etag}last-modified: Thu, 01 Jan 2026 00:00:0{second} GMT\r\n\
                     content-type: text/plain\r\nx-amz-meta-owner: me\r\n\
                     content-length: {length}\r\nconnection: close\r\n\r\n{body}"
                )
            };
            let handle = Arc::new(handle);
            std::thread::spawn(move || {
                for stream in listener.incoming() {
                    let handle = handle.clone();
                    // A client that breaks off a request is no failure.
                    std::thread::spawn(move || handle(stream.unwrap()));
                }
            });
            server
        }

        fn is_open(&self) -> bool {
            self.open.load(Relaxed)
        }

        fn wait_for_held(&self) {
            self.held.recv_timeout(Duration::from_secs(20)).expect("a request to hold");
        }

        /// Upload a file of three parts.
        fn upload(&self, transfers: &Arc<Transfers>, dir: &Path) -> JobId {
            let path = dir.join("big.bin");
            std::fs::File::create(&path).unwrap().set_len(SINGLE_PUT_LIMIT + 1).unwrap();
            transfers.upload(self.session.clone(), "bucket".into(), String::new(), vec![path])
        }

        /// Have the server copy an object too large for one request.
        fn copy(&self, transfers: &Arc<Transfers>) -> JobId {
            let items = vec![RemoteItem { key: "big.bin".into(), size: TOO_LARGE }];
            let source = CopySource { session: self.session.clone(), bucket: "bucket".into(), items };
            transfers.copy_items(source, self.session.clone(), "other".into(), String::new(), true)
        }

        /// Rename such an object, or the folder `old/` with one in it, to `new`.
        fn rename(&self, transfers: &Arc<Transfers>, key: &str) -> JobId {
            let from = RemoteItem { key: key.into(), size: TOO_LARGE };
            transfers.rename(self.session.clone(), "bucket".into(), from, "new".into())
        }
    }

    fn end_of(transfers: &Transfers, id: JobId) -> JobStatus {
        let started = Instant::now();
        while transfers.has_running() {
            assert!(started.elapsed() < Duration::from_secs(20), "the job doesn't end");
            std::thread::sleep(Duration::from_millis(5));
        }
        transfers.snapshot(id).unwrap().status
    }

    fn holds_part_2(request: &str) -> Treat {
        if request.contains("partNumber=2") { Treat::Hold } else { Treat::Take }
    }

    #[test]
    fn a_multipart_upload_that_fails_is_not_left_open() {
        let refused = JobStatus::Failed("Access denied".into());
        let completes = |request: &str| request.starts_with("POST") && request.contains("uploadId=");
        let dir = tempfile::tempdir().unwrap();
        let run = |server: &MultipartServer| {
            let transfers = Transfers::new(1);
            let id = server.upload(&transfers, dir.path());
            end_of(&transfers, id)
        };

        let server = MultipartServer::start(|_| Treat::Take);
        assert_eq!(run(&server), JobStatus::Done);
        assert!(server.stored.load(Relaxed) && !server.is_open());

        let server =
            MultipartServer::start(move |request| if completes(request) { Treat::Refuse } else { Treat::Take });
        assert_eq!(run(&server), refused);
        assert!(!server.is_open(), "completing failed");

        // The object is there, but the answer says otherwise. The abort finds no upload, which is not what went wrong.
        let server =
            MultipartServer::start(move |request| if completes(request) { Treat::TakeButRefuse } else { Treat::Take });
        assert_eq!(run(&server), refused);
        assert!(server.stored.load(Relaxed));

        // The abort is never answered.
        let server = MultipartServer::start(move |request| {
            if completes(request) {
                Treat::Refuse
            } else if request.starts_with("DELETE") {
                Treat::Hold
            } else {
                Treat::Take
            }
        });
        assert_eq!(run(&server), refused);

        // Part 2 is still being sent when part 1 fails.
        let server = MultipartServer::start(|request| {
            if request.contains("partNumber=1") { Treat::Refuse } else { holds_part_2(request) }
        });
        assert_eq!(run(&server), refused);
        assert!(!server.is_open(), "a part failed");
    }

    #[test]
    fn a_file_that_changed_while_it_waited_is_uploaded_as_it_is_now() {
        // A small file goes first. Once its request arrives, the other one, which was counted already, gets a new size.
        for (before, now) in [(3, 5), (0, 5), (5, 0), (3, SINGLE_PUT_LIMIT + 1), (SINGLE_PUT_LIMIT + 1, 3)] {
            let dir = tempfile::tempdir().unwrap();
            let (first, second) = (dir.path().join("1"), dir.path().join("2"));
            let resize = |path: &Path, size| std::fs::File::create(path).unwrap().set_len(size).unwrap();
            resize(&first, 7);
            resize(&second, before);
            let (path, sent) = (second.clone(), Arc::new(Mutex::new(Vec::new())));
            let log = sent.clone();
            let server = MultipartServer::start(move |request| {
                if request.contains("/bucket/1?") {
                    resize(&path, now);
                }
                log.lock().unwrap().push(request.to_owned());
                Treat::Take
            });
            let transfers = Transfers::new(1);
            let id = transfers.upload(server.session.clone(), "bucket".into(), String::new(), vec![first, second]);
            assert_eq!(end_of(&transfers, id), JobStatus::Done);
            let job = transfers.snapshot(id).unwrap();
            assert_eq!((job.total, job.bytes_done), (Total::Counted { items: 2, bytes: 7 + now }, 7 + now));
            // One request each, or for the large one: start, three parts, complete.
            let requests = if now > SINGLE_PUT_LIMIT { 1 + 5 } else { 1 + 1 };
            assert_eq!(sent.lock().unwrap().len(), requests, "from {before} to {now}");
        }
    }

    #[test]
    fn a_file_that_changes_while_it_is_sent_fails_alone_and_is_tried_once() {
        let dir = tempfile::tempdir().unwrap();
        let (big, small) = (dir.path().join("big"), dir.path().join("small"));
        std::fs::File::create(&big).unwrap().set_len(SINGLE_PUT_LIMIT + 1).unwrap();
        std::fs::write(&small, "small").unwrap();
        let (path, parts) = (big.clone(), Arc::new(AtomicU64::new(0)));
        let sent = parts.clone();
        let server = MultipartServer::start(move |request| {
            if request.contains("?uploads") {
                std::fs::File::options().append(true).open(&path).unwrap().set_len(SINGLE_PUT_LIMIT + 2).unwrap();
            }
            sent.fetch_add(request.contains("partNumber=").into(), Relaxed);
            Treat::Take
        });
        let transfers = Transfers::new(1);
        let id = transfers.upload(server.session.clone(), "bucket".into(), String::new(), vec![big.clone(), small]);
        assert_eq!(end_of(&transfers, id), JobStatus::Partial);
        let job = transfers.snapshot(id).unwrap();
        let message = "The file was changed while it was being uploaded. Try again";
        assert_eq!(job.failures, [(big.display().to_string(), message.to_owned())]);
        assert_eq!(job.items_done, 1);
        assert!(!server.is_open() && !server.stored.load(Relaxed));
        assert!(parts.load(Relaxed) <= 3, "no part is sent again");
    }

    #[test]
    fn a_late_answer_fails_what_the_user_waits_to_see_but_no_transfer() {
        let starting = |treat: fn(&str) -> Treat| {
            let mut server = MultipartServer::start(treat);
            Arc::get_mut(&mut server.session).unwrap().answer_limit = Duration::from_millis(10);
            server
        };

        let silent = starting(|_| Treat::Hold);
        let session = &silent.session;
        let asked = async {
            let gives_up = |error: Error| assert_eq!(error.message(), Error::no_answer().message());
            gives_up(session.verify(Some("bucket")).await.unwrap_err());
            gives_up(session.list_page("bucket", "", false, None).await.map(drop).unwrap_err());
            gives_up(session.usage("bucket", "").await.unwrap_err());
            gives_up(session.get("bucket", "big.bin").await.map(drop).unwrap_err());
        };
        crate::runtime()
            .block_on(async { tokio::time::timeout(Duration::from_secs(10), asked).await })
            .expect("each to give up");
        let dir = tempfile::tempdir().unwrap();
        let transfers = Transfers::new(1);
        for (key, size) in [("old/", 0), ("big.bin", 3)] {
            let items = vec![RemoteItem { key: key.into(), size }];
            let id = transfers.download(session.clone(), "bucket".into(), items, dir.path().join("down"));
            assert!(matches!(end_of(&transfers, id), JobStatus::Failed(_)), "{key}");
        }

        // Here every single answer comes later than that.
        let late = || {
            starting(|_| {
                std::thread::sleep(Duration::from_millis(30));
                Treat::Take
            })
        };
        let done = |id| {
            assert_eq!(end_of(&transfers, id), JobStatus::Done, "{:?}", transfers.snapshot(id).unwrap().failures);
        };
        let server = late();
        done(server.upload(&transfers, dir.path()));
        assert!(server.stored.load(Relaxed));
        let small = dir.path().join("small.txt");
        std::fs::write(&small, "small").unwrap();
        done(transfers.upload(server.session.clone(), "bucket".into(), String::new(), vec![small]));

        for key in ["big.bin", "old/"] {
            let server = late();
            done(server.rename(&transfers, key));
            assert!(server.original.lock().unwrap().deleted, "{key}");
        }

        done(late().copy(&transfers));
        let server = late();
        done(transfers.delete(
            server.session.clone(),
            "bucket".into(),
            vec![RemoteItem { key: "old/".into(), size: 0 }],
        ));
        crate::runtime().block_on(server.session.create_folder("bucket", "new/")).unwrap();

        // Between connections the contents pass through this machine.
        let (from, to) = (late(), late());
        from.original.lock().unwrap().size = 3;
        let items = vec![RemoteItem { key: "big.bin".into(), size: 3 }];
        let source = CopySource { session: from.session.clone(), bucket: "bucket".into(), items };
        done(transfers.copy_items(source, to.session.clone(), "other".into(), String::new(), true));
    }

    #[test]
    fn cancelling_in_the_middle_of_a_part_aborts_the_upload() {
        let dir = tempfile::tempdir().unwrap();
        for work in ["upload", "copy", "rename", "rename a folder"] {
            let server = MultipartServer::start(holds_part_2);
            let transfers = Transfers::new(1);
            let id = match work {
                "upload" => server.upload(&transfers, dir.path()),
                "copy" => server.copy(&transfers),
                "rename" => server.rename(&transfers, "big.bin"),
                _ => server.rename(&transfers, "old/"),
            };
            server.wait_for_held();
            assert!(server.is_open());
            transfers.cancel(id);
            assert_eq!(end_of(&transfers, id), JobStatus::Cancelled);
            assert!(!server.is_open(), "{work}");
        }
    }

    #[test]
    fn a_copy_in_parts_is_cut_from_the_object_and_not_from_the_listing() {
        // Listed with 6 GB. By now it is larger, or empty and has no parts.
        for size in [TOO_LARGE, 8 * GIB + 5, 0] {
            let start = || {
                let server = MultipartServer::start(|_| Treat::Take);
                server.original.lock().unwrap().replace(size);
                server
            };
            let whole = [(2, 0, size)];

            let server = start();
            let transfers = Transfers::new(1);
            let id = server.rename(&transfers, "big.bin");
            assert_eq!(end_of(&transfers, id), JobStatus::Done, "{size}");
            let original = server.original.lock().unwrap();
            assert_eq!(original.copy, whole);
            assert!(original.deleted);
            if size >= TOO_LARGE {
                let headers =
                    ["content-type", "x-amz-meta-owner", "x-amz-tagging"].map(|name| &*original.headers[name]);
                assert_eq!(headers, ["text/plain", "me", "env=test"]);
            }

            // Saving the properties of an object copies it onto itself.
            let server = start();
            let metadata = ObjectMetadata { content_type: Some("text/html".into()), ..ObjectMetadata::default() };
            let saved = server.session.set_metadata("bucket", "big.bin", TOO_LARGE, &metadata);
            crate::runtime().block_on(saved).unwrap();
            let original = server.original.lock().unwrap();
            assert_eq!(original.copy, whole);
            if size >= TOO_LARGE {
                assert_eq!(original.headers["content-type"], "text/html");
                assert!(!original.headers.contains_key("x-amz-meta-owner"), "removed in Properties");
            }
        }
    }

    #[test]
    fn an_object_replaced_while_its_parts_are_copied_is_not_copied_and_stays() {
        let sizes = [TOO_LARGE, 8 * GIB, 1024];
        for (marks, sizes) in [(Marks::Etag, &sizes[..]), (Marks::Date, &sizes), (Marks::Nothing, &sizes[1..])] {
            for &size in sizes {
                for work in ["rename", "rename a folder", "properties"] {
                    let server = MultipartServer::start_with(marks, move |request| {
                        if request.contains("partNumber=3&") { Treat::Replace(size) } else { Treat::Take }
                    });
                    let transfers = Transfers::new(1);
                    let failure = match work {
                        "properties" => {
                            let metadata = ObjectMetadata::default();
                            let saved = server.session.set_metadata("bucket", "big.bin", TOO_LARGE, &metadata);
                            crate::runtime().block_on(saved).unwrap_err().message().to_owned()
                        }
                        _ => {
                            let key = if work == "rename" { "big.bin" } else { "old/" };
                            let id = server.rename(&transfers, key);
                            end_of(&transfers, id);
                            let job = transfers.snapshot(id).unwrap();
                            format!("{:?} {:?}", job.status, job.failures)
                        }
                    };
                    let case = format!("{work}, {marks:?}, {size}");
                    assert!(failure.contains("was changed while"), "{case}: {failure}");
                    let original = server.original.lock().unwrap();
                    assert_eq!(original.copy, [], "{case}");
                    assert!(!original.deleted && !server.is_open(), "{case}");
                }
            }
        }
    }

    #[test]
    fn an_original_that_cannot_be_checked_after_its_parts_were_copied_stays() {
        let parts = AtomicU64::new(0);
        let server = MultipartServer::start(move |request| {
            if request.contains("partNumber=") {
                parts.fetch_add(1, Relaxed);
            }
            if request.starts_with("HEAD") && parts.load(Relaxed) > 0 { Treat::Refuse } else { Treat::Take }
        });
        let transfers = Transfers::new(1);
        let id = server.rename(&transfers, "big.bin");
        assert_eq!(end_of(&transfers, id), JobStatus::Failed("Access denied".into()));
        assert!(!server.original.lock().unwrap().deleted && !server.is_open());
    }

    #[test]
    fn an_object_that_fits_in_one_request_is_copied_without_looking_at_it_first() {
        let looks = |request: &str| request.starts_with("HEAD") && request.contains("big.bin");
        let server = MultipartServer::start(move |request| if looks(request) { Treat::Refuse } else { Treat::Take });
        let transfers = Transfers::new(1);
        let from = RemoteItem { key: "big.bin".into(), size: 5 * GIB };
        let id = transfers.rename(server.session.clone(), "bucket".into(), from, "new".into());
        assert_eq!(end_of(&transfers, id), JobStatus::Done);
    }

    #[test]
    fn a_copy_between_connections_fits_an_object_that_has_grown_into_the_parts_s3_allows() {
        let source = MultipartServer::start(|_| Treat::Take);
        // The length of the first part tells how many there would be.
        let refuse = |request: &str| if request.contains("partNumber=2") { Treat::Refuse } else { Treat::Take };
        let dest = MultipartServer::start(refuse);
        let size = 200 * GIB;
        source.original.lock().unwrap().replace(size);
        let transfers = Transfers::new(1);
        let items = vec![RemoteItem { key: "big.bin".into(), size: 1 }];
        let from = CopySource { session: source.session.clone(), bucket: "bucket".into(), items };
        let id = transfers.copy_items(from, dest.session.clone(), "other".into(), String::new(), true);
        end_of(&transfers, id);
        let part = dest.original.lock().unwrap().part_length;
        assert!(part > 0 && size.div_ceil(part) <= 10_000, "{part}");
    }

    #[test]
    fn shutting_down_waits_for_the_abort_but_not_for_a_dead_network() {
        let dir = tempfile::tempdir().unwrap();
        let (one, two) = (MultipartServer::start(holds_part_2), MultipartServer::start(holds_part_2));
        let transfers = Transfers::new(1);
        one.upload(&transfers, dir.path());
        two.copy(&transfers);
        one.wait_for_held();
        two.wait_for_held();
        // Not on the list, and waiting for the upload to give up its slot.
        let item = RemoteItem { key: "a.txt".into(), size: 1 };
        transfers.drag_out(one.session.clone(), "bucket".into(), vec![item], dir.path().join("cache"));
        transfers.shut_down(Duration::from_secs(20));
        assert!(!one.is_open() && !two.is_open());
        assert!(transfers.jobs.lock().unwrap().iter().all(|job| snapshot(job).status == JobStatus::Cancelled));

        let dead = MultipartServer::start(|request| match request {
            _ if request.starts_with("DELETE") => Treat::Hold,
            _ => holds_part_2(request),
        });
        dead.upload(&transfers, dir.path());
        dead.wait_for_held();
        transfers.shut_down(Duration::from_millis(100));
        assert!(transfers.has_running(), "it gave up at its limit");
    }

    #[test]
    fn a_drag_out_over_the_limit_offers_nothing_and_deletes_its_folder() {
        let session = offline_session();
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
        assert!(!transfers.has_running());
        assert!(transfers.take_finished().is_empty(), "a drag-out that was never listed is not announced");
    }
}
