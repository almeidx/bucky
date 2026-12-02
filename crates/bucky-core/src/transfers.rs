//! Long-running work the user starts and watches: uploads, downloads,
//! deletes and renames. Each is a [`Job`] with live counters the UI samples;
//! all jobs share one limit on files in flight.

use std::collections::HashSet;
use std::path::{Component, Path, PathBuf};
use std::pin::Pin;
use std::sync::atomic::{AtomicU64, Ordering::Relaxed};
use std::sync::{Arc, Mutex};
use std::task::{Context, Poll};
use std::time::{Duration, Instant};

use aws_sdk_s3::primitives::{ByteStream, Length};
use aws_sdk_s3::types::{CompletedMultipartUpload, CompletedPart};
use aws_smithy_types::body::SdkBody;
use bytes::Bytes;
use http_body::{Body, Frame, SizeHint};
use tokio::io::AsyncWriteExt;
use tokio::sync::Semaphore;
use tokio::task::JoinSet;
use tokio_util::sync::CancellationToken;

use crate::error::{Error, ErrorKind, Result};
use crate::session::{DELETE_BATCH, Session};

/// Files up to this size go up in one request.
const SINGLE_PUT_LIMIT: u64 = 32 * 1024 * 1024;
const MIN_PART_SIZE: u64 = 16 * 1024 * 1024;
/// S3 allows 10,000 parts; stay under with room to spare.
const MAX_PARTS: u64 = 9_000;
/// Parts of one file uploaded at once.
const PART_CONCURRENCY: usize = 4;
/// Copies in flight while renaming a folder.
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
    /// Empty a bucket, then delete it.
    DeleteBucket,
    /// Download to a private cache, then hand the file to another application.
    Open,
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
    /// Folder prefixes whose listing the job changed.
    pub prefixes: Vec<String>,
}

/// A key to act on: an object, or a folder (prefix ending in `/`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RemoteItem {
    pub key: String,
    pub size: u64,
}

impl RemoteItem {
    pub fn is_folder(&self) -> bool {
        self.key.ends_with('/')
    }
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
    /// Where an `Open` job (or a single-file download) put the file.
    output_path: Mutex<Option<PathBuf>>,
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
}

impl Transfers {
    pub fn new(parallel_files: usize) -> Arc<Self> {
        Arc::new(Self {
            jobs: Mutex::new(Vec::new()),
            next_id: AtomicU64::new(1),
            slots: Arc::new(Semaphore::new(parallel_files.clamp(1, 32))),
            finished: Mutex::new(Vec::new()),
        })
    }

    pub fn snapshots(&self) -> Vec<JobSnapshot> {
        self.jobs.lock().unwrap().iter().map(|job| snapshot(job)).collect()
    }

    pub fn snapshot(&self, id: JobId) -> Option<JobSnapshot> {
        self.jobs.lock().unwrap().iter().find(|j| j.id == id).map(|job| snapshot(job))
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
        crate::spawn(async move {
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
        scope: JobScope,
        bucket: String,
        prefix: String,
        sources: Vec<PathBuf>,
    ) -> JobId {
        let title = match sources.as_slice() {
            [one] => format!("Upload {}", file_label(one)),
            many => format!("Upload {} items", many.len()),
        };
        self.start(JobKind::Upload, title, scope, move |job, slots| async move {
            let files = tokio::task::spawn_blocking(move || collect_uploads(&sources, &prefix))
                .await
                .map_err(|e| Error::new(ErrorKind::Local, e.to_string()))?;
            let files = files?;
            job.items_total.store(files.len() as u64, Relaxed);
            job.bytes_total.store(files.iter().map(|f| f.size).sum(), Relaxed);
            let mut tasks = JoinSet::new();
            for file in files {
                let permit = tokio::select! {
                    permit = slots.clone().acquire_owned() => permit.expect("semaphore is never closed"),
                    () = job.cancel.cancelled() => break,
                };
                let (job, session, bucket) = (job.clone(), session.clone(), bucket.clone());
                tasks.spawn(async move {
                    let result = upload_file(&session, &job, &bucket, &file).await;
                    drop(permit);
                    match result {
                        Ok(()) => {
                            job.items_done.fetch_add(1, Relaxed);
                        }
                        Err(e) if e.is_cancelled() => {}
                        Err(e) => job.fail_item(&file.path.display().to_string(), &e),
                    }
                });
                // Reap finished uploads so a large folder does not pile up handles.
                while tasks.try_join_next().is_some() {}
            }
            while tasks.join_next().await.is_some() {}
            job.check_cancelled()
        })
    }

    /// Download objects and folders into `dest_dir`. Names that already
    /// exist there get a ` (1)` suffix rather than being overwritten.
    pub fn download(
        self: &Arc<Self>,
        session: Arc<Session>,
        scope: JobScope,
        bucket: String,
        items: Vec<RemoteItem>,
        dest_dir: PathBuf,
    ) -> JobId {
        let title = match items.as_slice() {
            [one] => format!("Download {}", key_label(&one.key)),
            many => format!("Download {} items", many.len()),
        };
        self.start(JobKind::Download, title, scope, move |job, slots| async move {
            download_items(session, job, slots, bucket, items, dest_dir).await
        })
    }

    /// Download one object to a private folder; the snapshot's
    /// `output_path` is set when it is ready to open.
    pub fn open(
        self: &Arc<Self>,
        session: Arc<Session>,
        scope: JobScope,
        bucket: String,
        item: RemoteItem,
        cache_dir: PathBuf,
    ) -> JobId {
        let title = format!("Open {}", key_label(&item.key));
        self.start(JobKind::Open, title, scope, move |job, slots| async move {
            let dir = cache_dir.join(job.id.to_string());
            crate::paths::create_private_dir(&dir)
                .map_err(|e| Error::local("Could not create the cache folder", &e))?;
            download_items(session, job, slots, bucket, vec![item], dir).await
        })
    }

    /// Delete objects, and folders with everything in them.
    pub fn delete(
        self: &Arc<Self>,
        session: Arc<Session>,
        scope: JobScope,
        bucket: String,
        items: Vec<RemoteItem>,
    ) -> JobId {
        let title = match items.as_slice() {
            [one] => format!("Delete {}", key_label(&one.key)),
            many => format!("Delete {} items", many.len()),
        };
        self.start(JobKind::Delete, title, scope, move |job, _slots| async move {
            let mut keys = Vec::new();
            for item in items {
                if !item.is_folder() {
                    keys.push(item.key);
                    continue;
                }
                session
                    .list_keys(&bucket, &item.key, |page| {
                        job.check_cancelled()?;
                        keys.extend(page.into_iter().map(|(key, _)| key));
                        Ok(())
                    })
                    .await?;
            }
            job.items_total.store(keys.len() as u64, Relaxed);
            for batch in keys.chunks(DELETE_BATCH) {
                job.check_cancelled()?;
                delete_keys(&session, &job, &bucket, batch).await?;
            }
            Ok(())
        })
    }

    /// Rename (or move) an object or folder within its bucket: copy, then
    /// delete the original. A folder's originals are only deleted when every
    /// copy succeeded, so a failure never loses data.
    pub fn rename(
        self: &Arc<Self>,
        session: Arc<Session>,
        scope: JobScope,
        bucket: String,
        from: RemoteItem,
        to_key: String,
    ) -> JobId {
        let title = format!("Rename {} to {}", key_label(&from.key), key_label(&to_key));
        self.start(JobKind::Rename, title, scope, move |job, _slots| async move {
            move_one(&session, &job, &bucket, &from, &to_key).await
        })
    }

    /// Move objects and folders into the folder `dest` (`""` for the bucket's
    /// top level), keeping their names. Items already there are skipped.
    pub fn move_items(
        self: &Arc<Self>,
        session: Arc<Session>,
        scope: JobScope,
        bucket: String,
        items: Vec<RemoteItem>,
        dest: String,
    ) -> JobId {
        let into = if dest.is_empty() { bucket.clone() } else { key_label(&dest).to_owned() };
        let title = match items.as_slice() {
            [one] => format!("Move {} to {into}", key_label(&one.key)),
            many => format!("Move {} items to {into}", many.len()),
        };
        self.start(JobKind::Move, title, scope, move |job, _slots| async move {
            for from in &items {
                job.check_cancelled()?;
                if crate::listing::parent_prefix(&from.key) == dest {
                    continue;
                }
                let suffix = if from.is_folder() { "/" } else { "" };
                let to_key = format!("{dest}{}{suffix}", key_label(&from.key));
                let failed_before = job.items_failed.load(Relaxed);
                match move_one(&session, &job, &bucket, from, &to_key).await {
                    Ok(()) => {}
                    Err(e) if e.is_cancelled() => return Err(e),
                    // A folder whose objects failed already counted them.
                    Err(_) if job.items_failed.load(Relaxed) > failed_before => {}
                    Err(e) => job.fail_item(key_label(&from.key), &e),
                }
            }
            Ok(())
        })
    }

    /// Delete everything in a bucket, then the bucket. When any object can't
    /// be deleted, the bucket is kept.
    pub fn delete_bucket(self: &Arc<Self>, session: Arc<Session>, scope: JobScope, bucket: String) -> JobId {
        let title = format!("Delete bucket {bucket}");
        self.start(JobKind::DeleteBucket, title, scope, move |job, _slots| async move {
            let mut keys = Vec::new();
            session
                .list_keys(&bucket, "", |page| {
                    job.check_cancelled()?;
                    keys.extend(page.into_iter().map(|(key, _)| key));
                    Ok(())
                })
                .await?;
            job.items_total.store(keys.len() as u64 + 1, Relaxed);
            for batch in keys.chunks(DELETE_BATCH) {
                job.check_cancelled()?;
                delete_keys(&session, &job, &bucket, batch).await?;
            }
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

/// Copy `from` to `to_key`, then delete the original; for a folder, every
/// object below it, deleting the originals only once all copies succeeded.
/// Adds to the job's counters.
async fn move_one(session: &Arc<Session>, job: &Arc<Job>, bucket: &str, from: &RemoteItem, to_key: &str) -> Result<()> {
    if from.is_folder() != to_key.ends_with('/') || (from.is_folder() && to_key.starts_with(&from.key)) {
        return Err(Error::invalid("A folder can't be moved into itself"));
    }
    if session.exists(bucket, to_key).await? {
        return Err(Error::invalid(format!("“{}” already exists", key_label(to_key))));
    }
    if !from.is_folder() {
        job.items_total.fetch_add(1, Relaxed);
        job.bytes_total.fetch_add(from.size, Relaxed);
        session.copy(bucket, &from.key, to_key, from.size).await?;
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

    let mut keys: Vec<(String, u64)> = Vec::new();
    session
        .list_keys(bucket, &from.key, |page| {
            job.check_cancelled()?;
            keys.extend(page);
            Ok(())
        })
        .await?;
    job.items_total.fetch_add(keys.len() as u64, Relaxed);
    job.bytes_total.fetch_add(keys.iter().map(|(_, s)| s).sum(), Relaxed);

    let failed_before = job.items_failed.load(Relaxed);
    let gate = Arc::new(Semaphore::new(COPY_CONCURRENCY));
    let mut tasks = JoinSet::new();
    for (key, size) in &keys {
        job.check_cancelled()?;
        let permit = gate.clone().acquire_owned().await.expect("semaphore is never closed");
        let target = format!("{to_key}{}", &key[from.key.len()..]);
        let (session, job, bucket, key, size) = (session.clone(), job.clone(), bucket.to_owned(), key.clone(), *size);
        tasks.spawn(async move {
            let result = session.copy(&bucket, &key, &target, size).await;
            drop(permit);
            match result {
                Ok(()) => {
                    job.items_done.fetch_add(1, Relaxed);
                    job.bytes_done.fetch_add(size, Relaxed);
                }
                Err(e) => job.fail_item(&key, &e),
            }
        });
        while tasks.try_join_next().is_some() {}
    }
    while tasks.join_next().await.is_some() {}
    job.check_cancelled()?;
    if job.items_failed.load(Relaxed) > failed_before {
        return Err(Error::new(ErrorKind::Service, "Some objects could not be copied; the originals were kept"));
    }
    let originals: Vec<String> = keys.into_iter().map(|(k, _)| k).collect();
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

async fn delete_keys(session: &Session, job: &Job, bucket: &str, keys: &[String]) -> Result<()> {
    if keys.is_empty() {
        return Ok(());
    }
    let failures = session.delete_batch(bucket, keys).await?;
    let failed: HashSet<&str> = failures.iter().map(|f| f.key.as_str()).collect();
    job.items_done.fetch_add((keys.len() - failed.len().min(keys.len())) as u64, Relaxed);
    for failure in &failures {
        job.fail_item(&failure.key, &Error::new(ErrorKind::Service, failure.message.clone()));
    }
    Ok(())
}

fn file_label(path: &Path) -> String {
    path.file_name().map_or_else(|| path.display().to_string(), |n| n.to_string_lossy().into_owned())
}

/// The last segment of a key, without a folder's trailing slash.
pub fn key_label(key: &str) -> &str {
    let trimmed = key.strip_suffix('/').unwrap_or(key);
    trimmed.rsplit_once('/').map_or(trimmed, |(_, last)| last)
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
        let meta =
            std::fs::metadata(source).map_err(|e| Error::local(&format!("Could not read {}", source.display()), &e))?;
        let name = file_label(source);
        if meta.is_file() {
            files.push(UploadFile { path: source.clone(), key: format!("{prefix}{name}"), size: meta.len() });
            continue;
        }
        let mut stack = vec![(source.clone(), format!("{prefix}{name}/"))];
        let mut empty_dirs = Vec::new();
        while let Some((dir, key_prefix)) = stack.pop() {
            let mut any = false;
            let entries =
                std::fs::read_dir(&dir).map_err(|e| Error::local(&format!("Could not read {}", dir.display()), &e))?;
            for entry in entries {
                let entry = entry.map_err(|e| Error::local(&format!("Could not read {}", dir.display()), &e))?;
                let path = entry.path();
                let file_type = entry.file_type().map_err(|e| Error::local("Could not read a file type", &e))?;
                let child = entry.file_name().to_string_lossy().into_owned();
                if file_type.is_dir() {
                    any = true;
                    stack.push((path, format!("{key_prefix}{child}/")));
                } else if let Ok(meta) = std::fs::metadata(&path)
                    && meta.is_file()
                {
                    any = true;
                    files.push(UploadFile { path, key: format!("{key_prefix}{child}"), size: meta.len() });
                }
            }
            if !any {
                empty_dirs.push(key_prefix);
            }
        }
        // Keep empty folders visible: S3 has no folders, only a placeholder object.
        files.extend(empty_dirs.into_iter().map(|key| UploadFile { path: PathBuf::new(), key, size: 0 }));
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
    if file.size <= SINGLE_PUT_LIMIT {
        let body = file_body(&file.path, 0, file.size, job).await?;
        let put = session.client_for(bucket).put_object().bucket(bucket).key(&file.key).content_type(&content_type);
        let request = put.content_length(file.size as i64).body(body);
        return tokio::select! {
            result = request.send() => result.map(drop).map_err(Error::from),
            () = job.cancel.cancelled() => Err(Error::cancelled()),
        };
    }

    let upload_id = session.start_multipart(bucket, &file.key, &content_type).await?;
    let client = session.client_for(bucket);
    let result: Result<Vec<CompletedPart>> = async {
        let part = part_size(file.size);
        let count = file.size.div_ceil(part);
        let gate = Arc::new(Semaphore::new(PART_CONCURRENCY));
        let mut tasks = JoinSet::new();
        for index in 0..count {
            let permit = tokio::select! {
                permit = gate.clone().acquire_owned() => permit.expect("semaphore is never closed"),
                () = job.cancel.cancelled() => return Err(Error::cancelled()),
            };
            let offset = index * part;
            let length = part.min(file.size - offset);
            let number = (index + 1) as i32;
            let (client, job, path) = (client.clone(), job.clone(), file.path.clone());
            let (bucket, key, upload_id) = (bucket.to_owned(), file.key.clone(), upload_id.clone());
            tasks.spawn(async move {
                let body = file_body(&path, offset, length, &job).await?;
                let request = client
                    .upload_part()
                    .bucket(bucket)
                    .key(key)
                    .upload_id(upload_id)
                    .part_number(number)
                    .content_length(length as i64)
                    .body(body);
                let output = tokio::select! {
                    result = request.send() => result.map_err(Error::from)?,
                    () = job.cancel.cancelled() => return Err(Error::cancelled()),
                };
                drop(permit);
                Ok(CompletedPart::builder().set_e_tag(output.e_tag().map(str::to_owned)).part_number(number).build())
            });
        }
        let mut parts = Vec::with_capacity(count as usize);
        while let Some(joined) = tasks.join_next().await {
            let part = joined.map_err(|e| Error::new(ErrorKind::Service, e.to_string()))??;
            parts.push(part);
        }
        parts.sort_by_key(|p| p.part_number());
        Ok(parts)
    }
    .await;

    match result {
        Ok(parts) => {
            client
                .complete_multipart_upload()
                .bucket(bucket)
                .key(&file.key)
                .upload_id(&upload_id)
                .multipart_upload(CompletedMultipartUpload::builder().set_parts(Some(parts)).build())
                .send()
                .await?;
            Ok(())
        }
        Err(error) => {
            let _ = client.abort_multipart_upload().bucket(bucket).key(&file.key).upload_id(&upload_id).send().await;
            Err(error)
        }
    }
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
        .map_err(|e| Error::new(ErrorKind::Local, format!("Could not read {}: {e}", path.display())))?;
    let job = job.clone();
    let sent = Arc::new(AtomicU64::new(0));
    Ok(stream.map(move |body| {
        // A retry starts the body over; take back what the failed attempt counted.
        let previous = sent.swap(0, Relaxed);
        job.bytes_done.fetch_sub(previous, Relaxed);
        SdkBody::from_body_1_x(Counted { inner: body, job: job.clone(), sent: sent.clone() })
    }))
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
    tokio::fs::create_dir_all(&dest_dir)
        .await
        .map_err(|e| Error::local(&format!("Could not create {}", dest_dir.display()), &e))?;

    // Resolve every target first so totals are known and names are unique.
    let mut files = Vec::new();
    let mut taken = HashSet::new();
    for item in &items {
        job.check_cancelled()?;
        let root = unique_path(&dest_dir, key_label(&item.key), &mut taken);
        if !item.is_folder() {
            files.push(DownloadFile { key: item.key.clone(), size: item.size, path: root });
            continue;
        }
        tokio::fs::create_dir_all(&root)
            .await
            .map_err(|e| Error::local(&format!("Could not create {}", root.display()), &e))?;
        session
            .list_keys(&bucket, &item.key, |page| {
                job.check_cancelled()?;
                for (key, size) in page {
                    if let Some(relative) = safe_relative_path(&key[item.key.len()..]) {
                        files.push(DownloadFile { path: root.join(relative), key, size });
                    }
                }
                Ok(())
            })
            .await?;
    }
    // Where to point the user afterwards: the file, or the folder it all went to.
    let output = match (items.as_slice(), files.as_slice()) {
        ([only], [file]) if !only.is_folder() => file.path.clone(),
        _ => dest_dir.clone(),
    };
    *job.output_path.lock().unwrap() = Some(output);
    job.items_total.store(files.len() as u64, Relaxed);
    job.bytes_total.store(files.iter().map(|f| f.size).sum(), Relaxed);

    let mut tasks = JoinSet::new();
    for file in files {
        let permit = tokio::select! {
            permit = slots.clone().acquire_owned() => permit.expect("semaphore is never closed"),
            () = job.cancel.cancelled() => break,
        };
        let (session, job, bucket) = (session.clone(), job.clone(), bucket.clone());
        tasks.spawn(async move {
            let result = download_file(&session, &job, &bucket, &file).await;
            drop(permit);
            match result {
                Ok(()) => {
                    job.items_done.fetch_add(1, Relaxed);
                }
                Err(e) if e.is_cancelled() => {}
                Err(e) => job.fail_item(&file.key, &e),
            }
        });
        while tasks.try_join_next().is_some() {}
    }
    while tasks.join_next().await.is_some() {}
    job.check_cancelled()
}

async fn download_file(session: &Session, job: &Job, bucket: &str, file: &DownloadFile) -> Result<()> {
    job.check_cancelled()?;
    if file.key.ends_with('/') {
        // A folder placeholder: the folder itself is all there is to create.
        return tokio::fs::create_dir_all(&file.path)
            .await
            .map_err(|e| Error::local(&format!("Could not create {}", file.path.display()), &e));
    }
    if let Some(parent) = file.path.parent() {
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|e| Error::local(&format!("Could not create {}", parent.display()), &e))?;
    }
    let output = session
        .with_bucket(bucket, |client| {
            let request = client.get_object().bucket(bucket).key(&file.key);
            async move { Ok(request.send().await?) }
        })
        .await?;
    let partial = partial_path(&file.path);
    let result = async {
        let handle = tokio::fs::File::create(&partial)
            .await
            .map_err(|e| Error::local(&format!("Could not write {}", partial.display()), &e))?;
        let mut writer = tokio::io::BufWriter::with_capacity(WRITE_BUFFER, handle);
        let mut body = output.body;
        loop {
            let chunk = tokio::select! {
                chunk = body.next() => chunk,
                () = job.cancel.cancelled() => return Err(Error::cancelled()),
            };
            let Some(chunk) = chunk else { break };
            let chunk = chunk.map_err(|e| Error::new(ErrorKind::Network, format!("The download broke off: {e}")))?;
            writer
                .write_all(&chunk)
                .await
                .map_err(|e| Error::local(&format!("Could not write {}", partial.display()), &e))?;
            job.bytes_done.fetch_add(chunk.len() as u64, Relaxed);
        }
        writer.flush().await.map_err(|e| Error::local(&format!("Could not write {}", partial.display()), &e))?;
        tokio::fs::rename(&partial, &file.path)
            .await
            .map_err(|e| Error::local(&format!("Could not save {}", file.path.display()), &e))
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
    let (stem, ext) = match name.rsplit_once('.') {
        Some((stem, ext)) if !stem.is_empty() => (stem.to_owned(), format!(".{ext}")),
        _ => (name.clone(), String::new()),
    };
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
    use super::*;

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
    fn key_labels() {
        assert_eq!(key_label("a/b/c.txt"), "c.txt");
        assert_eq!(key_label("a/b/"), "b");
        assert_eq!(key_label("top"), "top");
    }
}
