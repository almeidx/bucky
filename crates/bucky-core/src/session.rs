//! One live connection: its clients (one per region) and the S3 operations
//! the app performs, named after what the user does rather than the API.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use aws_sdk_s3::config::SharedHttpClient;
use aws_sdk_s3::presigning::PresigningConfig;
use aws_sdk_s3::types::{CompletedMultipartUpload, CompletedPart, Delete, ObjectIdentifier};

use crate::config::Connection;
use crate::credentials::Credentials;
use crate::error::{Error, ErrorKind, Result};
use crate::listing::Entry;
use crate::s3::{self, Endpoint};

/// The largest object a single CopyObject request may copy.
pub const MAX_SINGLE_COPY: u64 = 5 * 1024 * 1024 * 1024;
const COPY_PART_SIZE: u64 = 512 * 1024 * 1024;
/// DeleteObjects accepts at most this many keys per request.
pub const DELETE_BATCH: usize = 1000;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Bucket {
    pub name: String,
    /// Seconds since the epoch, when the provider reports it.
    pub created: Option<i64>,
}

/// One page of a listing.
#[derive(Debug, Default)]
pub struct Page {
    pub entries: Vec<Entry>,
    pub next: Option<String>,
}

#[derive(Debug, Clone, Default)]
pub struct ObjectInfo {
    pub size: u64,
    pub modified: Option<i64>,
    pub content_type: Option<String>,
    pub etag: Option<String>,
    pub storage_class: Option<String>,
    pub metadata: Vec<(String, String)>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DeleteFailure {
    pub key: String,
    pub message: String,
}

type RegionListener = Box<dyn Fn(&str, &str) + Send + Sync>;

pub struct Session {
    endpoint: Endpoint,
    default_region: String,
    credentials: Credentials,
    http_client: Option<SharedHttpClient>,
    bucket_regions: Mutex<HashMap<String, String>>,
    clients: Mutex<HashMap<String, aws_sdk_s3::Client>>,
    on_region_learned: Mutex<Option<RegionListener>>,
}

impl Session {
    pub fn new(connection: &Connection, credentials: Credentials) -> Result<Arc<Self>> {
        let endpoint = Endpoint::of(connection)?;
        let http_client = match &connection.ca_bundle {
            Some(path) => {
                let pem = std::fs::read(path)
                    .map_err(|e| Error::local(&format!("Could not read {}", path.display()), &e))?;
                Some(s3::http_client_with_ca(pem)?)
            }
            None => None,
        };
        let region = connection.region.trim();
        Ok(Arc::new(Self {
            endpoint,
            default_region: if region.is_empty() { "us-east-1".to_owned() } else { region.to_owned() },
            credentials,
            http_client,
            bucket_regions: Mutex::new(connection.bucket_regions.clone().into_iter().collect()),
            clients: Mutex::new(HashMap::new()),
            on_region_learned: Mutex::new(None),
        }))
    }

    /// Called with `(bucket, region)` when a redirect reveals a bucket's region,
    /// so the owner can remember it across restarts.
    pub fn on_region_learned(&self, listener: impl Fn(&str, &str) + Send + Sync + 'static) {
        *self.on_region_learned.lock().unwrap() = Some(Box::new(listener));
    }

    pub fn credentials(&self) -> &Credentials {
        &self.credentials
    }

    fn client(&self, region: &str) -> aws_sdk_s3::Client {
        let mut clients = self.clients.lock().unwrap();
        clients
            .entry(region.to_owned())
            .or_insert_with(|| {
                s3::build_client(&self.endpoint, region, &self.credentials, self.http_client.clone())
            })
            .clone()
    }

    pub fn client_for(&self, bucket: &str) -> aws_sdk_s3::Client {
        let region = self.bucket_regions.lock().unwrap().get(bucket).cloned();
        self.client(region.as_deref().unwrap_or(&self.default_region))
    }

    /// Run `op` against the bucket's client. When the provider answers that
    /// the bucket lives elsewhere, remember the region it names and retry once.
    pub async fn with_bucket<T, F, Fut>(&self, bucket: &str, op: F) -> Result<T>
    where
        F: Fn(aws_sdk_s3::Client) -> Fut,
        Fut: Future<Output = Result<T>>,
    {
        match op(self.client_for(bucket)).await {
            Err(error) if error.kind() == ErrorKind::WrongRegion => {
                let Some(region) = error.region_hint().map(str::to_owned) else {
                    return Err(error);
                };
                let previous =
                    self.bucket_regions.lock().unwrap().insert(bucket.to_owned(), region.clone());
                if previous.as_deref() == Some(region.as_str()) {
                    return Err(error);
                }
                if let Some(listener) = self.on_region_learned.lock().unwrap().as_ref() {
                    listener(bucket, &region);
                }
                op(self.client(&region)).await
            }
            other => other,
        }
    }

    pub async fn list_buckets(&self) -> Result<Vec<Bucket>> {
        let client = self.client(&self.default_region);
        let mut buckets = Vec::new();
        let mut token: Option<String> = None;
        loop {
            let output =
                client.list_buckets().set_continuation_token(token.take()).send().await?;
            buckets.extend(output.buckets().iter().filter_map(|bucket| {
                Some(Bucket {
                    name: bucket.name()?.to_owned(),
                    created: bucket.creation_date().map(|d| d.secs()),
                })
            }));
            match output.continuation_token() {
                Some(next) if !next.is_empty() => token = Some(next.to_owned()),
                _ => break,
            }
        }
        buckets.sort_by(|a, b| a.name.cmp(&b.name));
        Ok(buckets)
    }

    /// One page under `prefix`. With `recursive`, every object below the
    /// prefix is listed (names keep their inner `/`); otherwise folders are
    /// rolled up. The folder's own placeholder object is left out.
    pub async fn list_page(
        &self,
        bucket: &str,
        prefix: &str,
        recursive: bool,
        token: Option<String>,
    ) -> Result<Page> {
        let output = self
            .with_bucket(bucket, |client| {
                let request = client
                    .list_objects_v2()
                    .bucket(bucket)
                    .prefix(prefix)
                    .set_delimiter((!recursive).then(|| "/".to_owned()))
                    .set_continuation_token(token.clone());
                async move { Ok(request.send().await?) }
            })
            .await?;

        let mut entries = Vec::with_capacity(output.contents().len() + output.common_prefixes().len());
        for common in output.common_prefixes() {
            if let Some(name) = common.prefix().and_then(|p| p.strip_prefix(prefix)) {
                if !name.is_empty() && name != "/" {
                    entries.push(Entry::folder(name));
                }
            }
        }
        for object in output.contents() {
            let Some(name) = object.key().and_then(|k| k.strip_prefix(prefix)) else {
                continue;
            };
            if name.is_empty() {
                continue;
            }
            let size = object.size().unwrap_or(0).max(0) as u64;
            let modified = object.last_modified().map_or(0, |d| d.secs());
            if name.ends_with('/') && size == 0 {
                // A zero-byte "folder/" object: a folder placeholder.
                if !recursive {
                    entries.push(Entry::folder(name));
                }
                continue;
            }
            entries.push(Entry::file(name, size, modified));
        }
        let next = output
            .next_continuation_token()
            .filter(|t| !t.is_empty() && output.is_truncated().unwrap_or(false))
            .map(str::to_owned);
        Ok(Page { entries, next })
    }

    /// Every object key at or below `prefix`, page by page, including folder
    /// placeholders, for deleting, renaming or downloading a whole folder.
    pub async fn list_keys(
        &self,
        bucket: &str,
        prefix: &str,
        mut on_page: impl FnMut(Vec<(String, u64)>) -> Result<()>,
    ) -> Result<()> {
        let mut token = None;
        loop {
            let output = self
                .with_bucket(bucket, |client| {
                    let request = client
                        .list_objects_v2()
                        .bucket(bucket)
                        .prefix(prefix)
                        .set_continuation_token(token.clone());
                    async move { Ok(request.send().await?) }
                })
                .await?;
            let keys = output
                .contents()
                .iter()
                .filter_map(|o| Some((o.key()?.to_owned(), o.size().unwrap_or(0).max(0) as u64)))
                .collect();
            on_page(keys)?;
            match output.next_continuation_token() {
                Some(next) if output.is_truncated().unwrap_or(false) && !next.is_empty() => {
                    token = Some(next.to_owned())
                }
                _ => return Ok(()),
            }
        }
    }

    /// Number of objects and their total size at or below `prefix`.
    pub async fn usage(&self, bucket: &str, prefix: &str) -> Result<(u64, u64)> {
        let (mut count, mut bytes) = (0u64, 0u64);
        self.list_keys(bucket, prefix, |page| {
            for (key, size) in page {
                if !key.ends_with('/') {
                    count += 1;
                    bytes += size;
                }
            }
            Ok(())
        })
        .await?;
        Ok((count, bytes))
    }

    pub async fn head(&self, bucket: &str, key: &str) -> Result<ObjectInfo> {
        let output = self
            .with_bucket(bucket, |client| {
                let request = client.head_object().bucket(bucket).key(key);
                async move { Ok(request.send().await?) }
            })
            .await?;
        let mut metadata: Vec<(String, String)> =
            output.metadata().map(|m| m.iter().map(|(k, v)| (k.clone(), v.clone())).collect()).unwrap_or_default();
        metadata.sort();
        Ok(ObjectInfo {
            size: output.content_length().unwrap_or(0).max(0) as u64,
            modified: output.last_modified().map(|d| d.secs()),
            content_type: output.content_type().map(str::to_owned),
            etag: output.e_tag().map(|e| e.trim_matches('"').to_owned()),
            storage_class: output.storage_class().map(|s| s.as_str().to_owned()),
            metadata,
        })
    }

    /// Delete up to [`DELETE_BATCH`] keys. Returns the keys the provider
    /// refused, with its reason.
    pub async fn delete_batch(&self, bucket: &str, keys: &[String]) -> Result<Vec<DeleteFailure>> {
        debug_assert!(keys.len() <= DELETE_BATCH);
        if keys.is_empty() {
            return Ok(Vec::new());
        }
        let objects: Vec<ObjectIdentifier> = keys
            .iter()
            .map(|key| ObjectIdentifier::builder().key(key).build().expect("key is set"))
            .collect();
        let delete = Delete::builder().set_objects(Some(objects)).quiet(true).build().expect("objects are set");
        let output = self
            .with_bucket(bucket, |client| {
                let request = client.delete_objects().bucket(bucket).delete(delete.clone());
                async move { Ok(request.send().await?) }
            })
            .await?;
        Ok(output
            .errors()
            .iter()
            .map(|e| DeleteFailure {
                key: e.key().unwrap_or_default().to_owned(),
                message: e.message().or(e.code()).unwrap_or("Not deleted").to_owned(),
            })
            .collect())
    }

    /// Server-side copy within `bucket`, in parts when the object is too large
    /// for one request.
    pub async fn copy(&self, bucket: &str, from: &str, to: &str, size: u64) -> Result<()> {
        let source = s3::encode_copy_source(bucket, from);
        if size <= MAX_SINGLE_COPY {
            self.with_bucket(bucket, |client| {
                let request = client.copy_object().bucket(bucket).key(to).copy_source(&source);
                async move {
                    request.send().await?;
                    Ok(())
                }
            })
            .await?;
            return Ok(());
        }

        let client = self.client_for(bucket);
        let upload = client.create_multipart_upload().bucket(bucket).key(to).send().await?;
        let upload_id = upload.upload_id().ok_or_else(|| Error::invalid("No upload id returned"))?.to_owned();
        let result: Result<Vec<CompletedPart>> = async {
            let mut parts = Vec::new();
            let mut offset = 0u64;
            let mut number = 1;
            while offset < size {
                let end = (offset + COPY_PART_SIZE).min(size) - 1;
                let output = client
                    .upload_part_copy()
                    .bucket(bucket)
                    .key(to)
                    .upload_id(&upload_id)
                    .part_number(number)
                    .copy_source(&source)
                    .copy_source_range(format!("bytes={offset}-{end}"))
                    .send()
                    .await?;
                let etag = output.copy_part_result().and_then(|r| r.e_tag()).map(str::to_owned);
                parts.push(CompletedPart::builder().set_e_tag(etag).part_number(number).build());
                offset = end + 1;
                number += 1;
            }
            Ok(parts)
        }
        .await;
        match result {
            Ok(parts) => {
                client
                    .complete_multipart_upload()
                    .bucket(bucket)
                    .key(to)
                    .upload_id(&upload_id)
                    .multipart_upload(CompletedMultipartUpload::builder().set_parts(Some(parts)).build())
                    .send()
                    .await?;
                Ok(())
            }
            Err(error) => {
                let _ = client.abort_multipart_upload().bucket(bucket).key(to).upload_id(&upload_id).send().await;
                Err(error)
            }
        }
    }

    /// A folder is a zero-byte object whose key ends in `/`.
    pub async fn create_folder(&self, bucket: &str, prefix: &str) -> Result<()> {
        debug_assert!(prefix.ends_with('/'));
        self.with_bucket(bucket, |client| {
            let request = client.put_object().bucket(bucket).key(prefix).content_length(0);
            async move {
                request.send().await?;
                Ok(())
            }
        })
        .await
    }

    /// Whether anything exists at `key`, or below it when it ends in `/`.
    pub async fn exists(&self, bucket: &str, key: &str) -> Result<bool> {
        if key.ends_with('/') {
            let page = self
                .with_bucket(bucket, |client| {
                    let request = client.list_objects_v2().bucket(bucket).prefix(key).max_keys(1);
                    async move { Ok(request.send().await?) }
                })
                .await?;
            return Ok(!page.contents().is_empty());
        }
        match self.head(bucket, key).await {
            Ok(_) => Ok(true),
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(false),
            Err(error) => Err(error),
        }
    }

    /// A link anyone can use to download `key` until it expires.
    pub async fn presign(&self, bucket: &str, key: &str, expires: Duration) -> Result<String> {
        let config = PresigningConfig::expires_in(expires).map_err(|e| Error::invalid(e.to_string()))?;
        let request = self.client_for(bucket).get_object().bucket(bucket).key(key).presigned(config).await?;
        Ok(request.uri().to_owned())
    }

    /// Check that the credentials work: list buckets, or when the key may
    /// not do that, list one key of `bucket`.
    pub async fn verify(&self, bucket: Option<&str>) -> Result<()> {
        match bucket {
            Some(bucket) => {
                self.with_bucket(bucket, |client| {
                    let request = client.list_objects_v2().bucket(bucket).max_keys(1);
                    async move {
                        request.send().await?;
                        Ok(())
                    }
                })
                .await
            }
            None => self.list_buckets().await.map(drop),
        }
    }

    /// Start a multipart upload, returning its id.
    pub(crate) async fn start_multipart(&self, bucket: &str, key: &str, content_type: &str) -> Result<String> {
        let output = self
            .with_bucket(bucket, |client| {
                let request =
                    client.create_multipart_upload().bucket(bucket).key(key).content_type(content_type);
                async move { Ok(request.send().await?) }
            })
            .await?;
        output.upload_id().map(str::to_owned).ok_or_else(|| Error::invalid("No upload id returned"))
    }
}
