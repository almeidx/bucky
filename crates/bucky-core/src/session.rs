//! One live connection: its clients (one per region) and the S3 operations
//! the app performs, named after what the user does rather than the API.

use std::collections::HashMap;
use std::ops::RangeInclusive;
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use aws_sdk_s3::config::SharedHttpClient;
use aws_sdk_s3::operation::get_object::GetObjectOutput;
use aws_sdk_s3::presigning::PresigningConfig;
use aws_sdk_s3::primitives::ByteStream;
use aws_sdk_s3::types::{
    BucketLocationConstraint, CompletedMultipartUpload, CompletedPart, CreateBucketConfiguration, Delete,
    MetadataDirective, ObjectIdentifier, Tag, Tagging,
};
use jiff::Timestamp;
use serde::{Deserialize, Serialize};
use tokio_util::sync::CancellationToken;

use crate::acl::{Acl, Grant};
use crate::config::Connection;
use crate::credentials::Credentials;
use crate::error::{Error, ErrorKind, Result};
use crate::format;
use crate::listing::{self, Entry};
use crate::s3::{self, Endpoint};

/// The largest object a single CopyObject request may copy.
const MAX_SINGLE_COPY: u64 = 5 * 1024 * 1024 * 1024;
const COPY_PART_SIZE: u64 = 512 * 1024 * 1024;
/// How long to wait for the server to abort an upload. What went wrong before
/// is only reported after that.
const ABORT_LIMIT: Duration = Duration::from_secs(if cfg!(test) { 2 } else { 30 });

/// How long to wait for an answer that only shows the user something, or starts a download.
const ANSWER_LIMIT: Duration = Duration::from_secs(2 * 60);

/// DeleteObjects accepts at most this many keys per request.
pub(crate) const DELETE_BATCH: usize = 1000;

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
    pub etag: Option<String>,
    pub storage_class: Option<String>,
    pub metadata: ObjectMetadata,
}

/// What can be changed about an object without changing its contents: the
/// standard headers it is served with and its custom (`x-amz-meta-*`) metadata.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ObjectMetadata {
    pub content_type: Option<String>,
    pub cache_control: Option<String>,
    pub content_disposition: Option<String>,
    pub content_encoding: Option<String>,
    pub content_language: Option<String>,
    /// Custom metadata, names without the `x-amz-meta-` prefix, sorted.
    pub custom: Vec<(String, String)>,
}

impl ObjectMetadata {
    fn custom_map(&self) -> Option<HashMap<String, String>> {
        (!self.custom.is_empty()).then(|| self.custom.iter().cloned().collect())
    }
}

/// Set `metadata`'s headers and custom metadata on a request that writes an
/// object (PutObject, CopyObject, CreateMultipartUpload).
macro_rules! with_metadata {
    ($request:expr, $metadata:expr) => {{
        let m: &ObjectMetadata = $metadata;
        $request
            .set_content_type(m.content_type.clone())
            .set_cache_control(m.cache_control.clone())
            .set_content_disposition(m.content_disposition.clone())
            .set_content_encoding(m.content_encoding.clone())
            .set_content_language(m.content_language.clone())
            .set_metadata(m.custom_map())
    }};
}

/// The headers and custom metadata a HeadObject or GetObject response
/// carries.
macro_rules! metadata_of {
    ($output:expr) => {{
        let output = &$output;
        let mut custom: Vec<(String, String)> =
            output.metadata().map(|m| m.iter().map(|(k, v)| (k.clone(), v.clone())).collect()).unwrap_or_default();
        custom.sort();
        ObjectMetadata {
            content_type: output.content_type().map(str::to_owned),
            cache_control: output.cache_control().map(str::to_owned),
            content_disposition: output.content_disposition().map(str::to_owned),
            content_encoding: output.content_encoding().map(str::to_owned),
            content_language: output.content_language().map(str::to_owned),
            custom,
        }
    }};
}

/// S3's limit on custom metadata: names and values together, in bytes.
const MAX_CUSTOM_METADATA: usize = 2048;
/// S3 allows this many tags per object.
pub const MAX_TAGS: usize = 10;

/// Check custom metadata before sending it. Names are sent as HTTP header
/// names and values as header values, so both stay within printable ASCII.
pub fn validate_custom_metadata(pairs: &[(String, String)]) -> Result<(), String> {
    let mut seen = std::collections::HashSet::new();
    for (name, value) in pairs {
        if name.is_empty() {
            return Err("Every metadata entry needs a name".into());
        }
        if !name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.') {
            return Err(format!("“{name}”: use letters, digits, “-”, “_” and “.” in metadata names"));
        }
        if !seen.insert(name.to_ascii_lowercase()) {
            return Err(format!("“{name}” appears twice (names ignore case)"));
        }
        if !value.bytes().all(|b| (b' '..=b'~').contains(&b)) {
            return Err(format!("“{name}”: metadata values are limited to plain ASCII text"));
        }
    }
    let size: usize = pairs.iter().map(|(n, v)| n.len() + v.len()).sum();
    if size > MAX_CUSTOM_METADATA {
        return Err(format!("Custom metadata is limited to {MAX_CUSTOM_METADATA} bytes in total"));
    }
    Ok(())
}

/// Check tags against the limits S3 enforces.
pub fn validate_tags(pairs: &[(String, String)]) -> Result<(), String> {
    if pairs.len() > MAX_TAGS {
        return Err(format!("An object can have at most {MAX_TAGS} tags"));
    }
    let mut seen = std::collections::HashSet::new();
    for (key, value) in pairs {
        if key.is_empty() {
            return Err("Every tag needs a name".into());
        }
        if key.chars().count() > 128 || value.chars().count() > 256 {
            return Err(format!("“{key}”: tag names are limited to 128 characters and values to 256"));
        }
        if key.to_ascii_lowercase().starts_with("aws:") {
            return Err("Tag names can't start with “aws:”".into());
        }
        if key.chars().chain(value.chars()).any(char::is_control) {
            return Err(format!("“{key}”: tags can't contain control characters"));
        }
        if !seen.insert(key.as_str()) {
            return Err(format!("“{key}” appears twice"));
        }
    }
    Ok(())
}

/// `k=v&k2=v2`, the form CreateMultipartUpload takes tags in.
fn tagging_query(tags: &[(String, String)]) -> String {
    use percent_encoding::{NON_ALPHANUMERIC, utf8_percent_encode};
    tags.iter()
        .map(|(k, v)| {
            format!("{}={}", utf8_percent_encode(k, NON_ALPHANUMERIC), utf8_percent_encode(v, NON_ALPHANUMERIC))
        })
        .collect::<Vec<_>>()
        .join("&")
}

/// The longest a presigned link can work: the SigV4 limit, which
/// S3-compatible services enforce.
const MAX_LINK_SECONDS: u64 = 7 * 86_400;
const LINK_NOT_A_COUNT: &str = "Enter a whole number above 0";
const LINK_TOO_LONG: &str = "Links can work for at most 7 days";

/// The unit a link's lifetime is entered in.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum LinkUnit {
    Minutes,
    Hours,
    Days,
}

impl LinkUnit {
    /// Every unit, in the order the Copy link dialog offers them.
    pub const ALL: [Self; 3] = [Self::Minutes, Self::Hours, Self::Days];

    /// Singular and plural.
    fn names(self) -> (&'static str, &'static str) {
        match self {
            Self::Minutes => ("minute", "minutes"),
            Self::Hours => ("hour", "hours"),
            Self::Days => ("day", "days"),
        }
    }

    pub fn label(self) -> &'static str {
        self.names().1
    }

    fn seconds(self) -> u64 {
        match self {
            Self::Minutes => 60,
            Self::Hours => 3600,
            Self::Days => 86_400,
        }
    }
}

/// How long a shared link works, in the unit the user chose. Only
/// [`LinkExpiry::parse`] checks it: a value read from settings may be out of
/// range, and goes through `parse` again before it is used.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct LinkExpiry {
    pub amount: u32,
    pub unit: LinkUnit,
}

impl Default for LinkExpiry {
    fn default() -> Self {
        Self::PRESETS[0]
    }
}

impl LinkExpiry {
    /// The durations offered with one click.
    pub const PRESETS: [Self; 3] = [
        Self { amount: 1, unit: LinkUnit::Hours },
        Self { amount: 1, unit: LinkUnit::Days },
        Self { amount: 7, unit: LinkUnit::Days },
    ];

    /// Read an amount as typed: a whole number above zero that, in `unit`,
    /// stays within what a presigned link can last.
    pub fn parse(amount: &str, unit: LinkUnit) -> Result<Self, &'static str> {
        let digits = amount.trim();
        if digits.is_empty() || !digits.bytes().all(|b| b.is_ascii_digit()) {
            return Err(LINK_NOT_A_COUNT);
        }
        // All digits, so parsing only fails on a number beyond `u32`.
        let expiry = Self { amount: digits.parse().map_err(|_| LINK_TOO_LONG)?, unit };
        match expiry.seconds() {
            0 => Err(LINK_NOT_A_COUNT),
            1..=MAX_LINK_SECONDS => Ok(expiry),
            _ => Err(LINK_TOO_LONG),
        }
    }

    fn seconds(self) -> u64 {
        u64::from(self.amount) * self.unit.seconds()
    }

    pub fn duration(self) -> Duration {
        Duration::from_secs(self.seconds())
    }

    /// `90 minutes`, `1 hour`, `3 days`.
    pub fn label(self) -> String {
        let (one, many) = self.unit.names();
        format::plural(u64::from(self.amount), one, many)
    }

    /// When a link made now stops working, in local time.
    pub fn expires(self) -> String {
        format::datetime(Timestamp::now().as_second().saturating_add_unsigned(self.seconds()))
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct DeleteFailure {
    pub key: String,
    pub message: String,
}

/// The object a copy is made of.
struct Original<'a> {
    bucket: &'a str,
    key: &'a str,
    /// Its size when it was last looked at, which may be long ago.
    size: u64,
}

type RegionListener = Box<dyn Fn(&str, &str) + Send + Sync>;

pub struct Session {
    connection_id: String,
    endpoint: Endpoint,
    default_region: String,
    credentials: Credentials,
    http_client: Option<SharedHttpClient>,
    bucket_regions: Mutex<HashMap<String, String>>,
    clients: Mutex<HashMap<String, aws_sdk_s3::Client>>,
    on_region_learned: Option<RegionListener>,
    /// Set once the provider says it has no ACLs, to stop asking on every copy.
    acls_unsupported: AtomicBool,
    /// [`ANSWER_LIMIT`], which tests shorten.
    pub(crate) answer_limit: Duration,
}

impl Session {
    /// Reads the connection's CA bundle, if it has one.
    pub fn new(connection: &Connection, credentials: Credentials) -> Result<Self> {
        let endpoint = Endpoint::of(connection)?;
        let http_client = match &connection.ca_bundle {
            Some(path) => {
                let pem = std::fs::read(path).map_err(|e| Error::io("read", path, &e))?;
                Some(s3::http_client_with_ca(pem)?)
            }
            None => None,
        };
        Ok(Self {
            connection_id: connection.id.clone(),
            endpoint,
            default_region: connection.effective_region().to_owned(),
            credentials,
            http_client,
            bucket_regions: Mutex::new(connection.bucket_regions.clone().into_iter().collect()),
            clients: Mutex::new(HashMap::new()),
            on_region_learned: None,
            acls_unsupported: AtomicBool::new(false),
            answer_limit: ANSWER_LIMIT,
        })
    }

    /// Call `listener` with `(bucket, region)` when a redirect reveals a
    /// bucket's region, so the owner can remember it across restarts.
    pub fn on_region_learned(mut self, listener: impl Fn(&str, &str) + Send + Sync + 'static) -> Self {
        self.on_region_learned = Some(Box::new(listener));
        self
    }

    pub fn connection_id(&self) -> &str {
        &self.connection_id
    }

    fn client(&self, region: &str) -> aws_sdk_s3::Client {
        let mut clients = self.clients.lock().unwrap();
        clients
            .entry(region.to_owned())
            .or_insert_with(|| s3::build_client(&self.endpoint, region, &self.credentials, self.http_client.clone()))
            .clone()
    }

    /// The region to sign the next request about `bucket` for.
    fn region_of(&self, bucket: &str) -> String {
        self.bucket_regions.lock().unwrap().get(bucket).unwrap_or(&self.default_region).clone()
    }

    fn client_for(&self, bucket: &str) -> aws_sdk_s3::Client {
        self.client(&self.region_of(bucket))
    }

    /// Run `op` against the bucket's client. When the provider answers that
    /// the bucket lives elsewhere, remember the region it names and retry once.
    async fn with_bucket<T, F, Fut>(&self, bucket: &str, op: F) -> Result<T>
    where
        F: Fn(aws_sdk_s3::Client) -> Fut,
        Fut: Future<Output = Result<T>>,
    {
        let tried = self.region_of(bucket);
        match op(self.client(&tried)).await {
            Err(error) if error.kind() == ErrorKind::WrongRegion => {
                let Some(region) = error.region_hint().map(str::to_owned) else {
                    return Err(error);
                };
                if region == tried {
                    return Err(error);
                }
                // A request running beside this one may have learned the region first.
                let known = self.bucket_regions.lock().unwrap().insert(bucket.to_owned(), region.clone());
                if known.as_deref() != Some(region.as_str())
                    && let Some(listener) = &self.on_region_learned
                {
                    listener(bucket, &region);
                }
                op(self.client(&region)).await
            }
            other => other,
        }
    }

    /// Give up on `request` when its answer takes too long. Only for requests that read: one that writes, or is a step
    /// of an upload, copy, move or deletion, must not fail because its answer is late.
    pub async fn in_time<T>(&self, request: impl Future<Output = Result<T>>) -> Result<T> {
        tokio::time::timeout(self.answer_limit, request).await.unwrap_or_else(|_| Err(Error::no_answer()))
    }

    /// The names of the buckets the credentials can list, sorted.
    pub async fn list_buckets(&self) -> Result<Vec<String>> {
        let client = self.client(&self.default_region);
        let mut names = Vec::new();
        let mut token: Option<String> = None;
        loop {
            let request = client.list_buckets().set_continuation_token(token.take());
            let output = self.in_time(async { Ok(request.send().await?) }).await?;
            names.extend(output.buckets().iter().filter_map(|bucket| bucket.name()).map(str::to_owned));
            match output.continuation_token() {
                Some(next) if !next.is_empty() => token = Some(next.to_owned()),
                _ => break,
            }
        }
        names.sort();
        Ok(names)
    }

    /// One page under `prefix`. With `recursive`, every object below the
    /// prefix is listed (names keep their inner `/`); otherwise folders are
    /// rolled up. The folder's own placeholder object is left out.
    pub async fn list_page(&self, bucket: &str, prefix: &str, recursive: bool, token: Option<String>) -> Result<Page> {
        let listing = self.with_bucket(bucket, |client| {
            let request = client
                .list_objects_v2()
                .bucket(bucket)
                .prefix(prefix)
                .set_delimiter((!recursive).then(|| "/".to_owned()))
                .set_continuation_token(token.clone());
            async move { Ok(request.send().await?) }
        });
        let output = self.in_time(listing).await?;

        let mut entries = Vec::with_capacity(output.contents().len() + output.common_prefixes().len());
        for common in output.common_prefixes() {
            if let Some(name) = common.prefix().and_then(|p| p.strip_prefix(prefix))
                && !name.is_empty()
                && name != "/"
            {
                entries.push(Entry::folder(name));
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
            if listing::is_placeholder(name, size) {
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

    /// One page of the object keys at or below `prefix` with their sizes,
    /// including folder placeholders, for deleting, renaming or downloading a
    /// whole folder, and the token of the next page.
    pub(crate) async fn keys_page(
        &self,
        bucket: &str,
        prefix: &str,
        token: Option<String>,
    ) -> Result<(Vec<(String, u64)>, Option<String>)> {
        let output = self
            .with_bucket(bucket, |client| {
                let request =
                    client.list_objects_v2().bucket(bucket).prefix(prefix).set_continuation_token(token.clone());
                async move { Ok(request.send().await?) }
            })
            .await?;
        let keys = output
            .contents()
            .iter()
            .filter_map(|o| Some((o.key()?.to_owned(), o.size().unwrap_or(0).max(0) as u64)))
            .collect();
        let next = output
            .next_continuation_token()
            .filter(|t| !t.is_empty() && output.is_truncated().unwrap_or(false))
            .map(str::to_owned);
        Ok((keys, next))
    }

    /// Number of objects and their total size at or below `prefix`.
    pub async fn usage(&self, bucket: &str, prefix: &str) -> Result<(u64, u64)> {
        let (mut count, mut bytes) = (0u64, 0u64);
        let mut token = None;
        loop {
            let (keys, next) = self.in_time(self.keys_page(bucket, prefix, token)).await?;
            for (key, size) in keys {
                if !listing::is_placeholder(&key, size) {
                    count += 1;
                    bytes += size;
                }
            }
            if next.is_none() {
                return Ok((count, bytes));
            }
            token = next;
        }
    }

    pub async fn head(&self, bucket: &str, key: &str) -> Result<ObjectInfo> {
        let output = self
            .with_bucket(bucket, |client| {
                let request = client.head_object().bucket(bucket).key(key);
                async move { Ok(request.send().await?) }
            })
            .await?;
        Ok(ObjectInfo {
            size: output.content_length().unwrap_or(0).max(0) as u64,
            modified: output.last_modified().map(|d| d.secs()),
            etag: output.e_tag().map(|e| e.trim_matches('"').to_owned()),
            storage_class: output.storage_class().map(|s| s.as_str().to_owned()),
            metadata: metadata_of!(output),
        })
    }

    /// Delete up to [`DELETE_BATCH`] keys. Returns the keys the provider
    /// refused, with its reason.
    pub(crate) async fn delete_batch(&self, bucket: &str, keys: &[String]) -> Result<Vec<DeleteFailure>> {
        debug_assert!(keys.len() <= DELETE_BATCH);
        let objects: Vec<ObjectIdentifier> =
            keys.iter().map(|key| ObjectIdentifier::builder().key(key).build().expect("key is set")).collect();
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

    /// Server-side copy of `from` in `from_bucket` to `to` in `bucket`, in
    /// parts when the object is too large for one request, going by the `size`
    /// it was listed with. The copy keeps the original's metadata, tags and
    /// grants. It is of one version of the original: when that changes while
    /// its parts are copied, the copy fails. A copy in parts stops when
    /// `cancel` is cancelled; a single request runs to its end.
    pub(crate) async fn copy(
        &self,
        from_bucket: &str,
        from: &str,
        bucket: &str,
        to: &str,
        size: u64,
        cancel: &CancellationToken,
    ) -> Result<()> {
        self.copy_object(Original { bucket: from_bucket, key: from, size }, bucket, to, None, cancel).await
    }

    /// Replace an object's headers and custom metadata. S3 can only do this by
    /// copying the object onto itself; its contents, tags and grants stay.
    pub async fn set_metadata(&self, bucket: &str, key: &str, size: u64, metadata: &ObjectMetadata) -> Result<()> {
        let original = Original { bucket, key, size };
        self.copy_object(original, bucket, key, Some(metadata), &CancellationToken::new()).await
    }

    async fn copy_object(
        &self,
        original: Original<'_>,
        bucket: &str,
        to: &str,
        replace: Option<&ObjectMetadata>,
        cancel: &CancellationToken,
    ) -> Result<()> {
        // A copy is written private, so its grants are read first and put back after.
        let grants = self.shared_grants(original.bucket, original.key).await?;
        self.copy_contents(original, bucket, to, replace, cancel).await?;
        let Some(grants) = grants else { return Ok(()) };
        // The copy belongs to whoever made it; keep that owner and their access.
        let mut acl = self.acl(bucket, to).await?;
        for grant in grants {
            if !acl.grants.contains(&grant) {
                acl.grants.push(grant);
            }
        }
        self.set_acl(bucket, to, &acl).await
    }

    /// An object's grants when anyone but its owner has access. `None` too
    /// when the provider has no ACLs or the key may not read them.
    async fn shared_grants(&self, bucket: &str, key: &str) -> Result<Option<Vec<Grant>>> {
        if self.acls_unsupported.load(Ordering::Relaxed) {
            return Ok(None);
        }
        match self.acl(bucket, key).await {
            Ok(acl) => Ok((!acl.is_private()).then_some(acl.grants)),
            Err(e) if e.kind() == ErrorKind::Unsupported => {
                self.acls_unsupported.store(true, Ordering::Relaxed);
                Ok(None)
            }
            Err(e) if e.kind() == ErrorKind::AccessDenied => Ok(None),
            Err(e) => Err(e),
        }
    }

    /// The request goes to the bucket written to, which fetches the original
    /// from its own bucket.
    async fn copy_contents(
        &self,
        original: Original<'_>,
        bucket: &str,
        to: &str,
        replace: Option<&ObjectMetadata>,
        cancel: &CancellationToken,
    ) -> Result<()> {
        let Original { bucket: from_bucket, key: from, size } = original;
        let source = s3::encode_copy_source(from_bucket, from);
        // Parts are cut from the size the object has now: by an old one, the end of an object that has grown since
        // would be left out.
        let now = if size > MAX_SINGLE_COPY { Some(self.head(from_bucket, from).await?) } else { None };
        let Some(now) = now.filter(|now| now.size > MAX_SINGLE_COPY) else {
            return self
                .with_bucket(bucket, |client| {
                    let mut request = client.copy_object().bucket(bucket).key(to).copy_source(&source);
                    if let Some(m) = replace {
                        request = with_metadata!(request.metadata_directive(MetadataDirective::Replace), m);
                    }
                    async move {
                        request.send().await?;
                        Ok(())
                    }
                })
                .await;
        };

        // A multipart copy starts a new object, so carry the metadata and tags over by hand.
        let metadata = replace.unwrap_or(&now.metadata);
        let tags = match self.tags(from_bucket, from).await {
            Ok(tags) => tags,
            Err(e) if e.kind() == ErrorKind::Unsupported => Vec::new(),
            Err(e) => return Err(e),
        };
        let upload = self.start_multipart(bucket, to, metadata, &tags).await?;
        let copy_parts = async {
            let mut parts = Vec::new();
            let mut offset = 0u64;
            let mut number = 1;
            while offset < now.size {
                let end = (offset + COPY_PART_SIZE).min(now.size) - 1;
                parts.push(upload.copy_part(number, &source, offset..=end).await?);
                offset = end + 1;
                number += 1;
            }
            Ok(parts)
        };
        let copy_one_version = async {
            let parts = copy_parts.await;
            // The parts are of one version only if the object is still the same. When a part failed, look too: an object
            // that shrank has the provider refuse the range, which doesn't tell the user what happened.
            match (parts, self.head(from_bucket, from).await) {
                (_, Ok(after)) if (after.size, after.modified, &after.etag) != (now.size, now.modified, &now.etag) => {
                    Err(Error::new(ErrorKind::Service, "The object was changed while it was being copied. Try again"))
                }
                (Ok(_), Err(error)) => Err(error),
                (parts, _) => parts,
            }
        };
        let parts = cancel.run_until_cancelled(copy_one_version).await;
        upload.finish(parts.unwrap_or_else(|| Err(Error::cancelled()))).await
    }

    /// An object's tags, sorted by name.
    pub async fn tags(&self, bucket: &str, key: &str) -> Result<Vec<(String, String)>> {
        let output = self
            .with_bucket(bucket, |client| {
                let request = client.get_object_tagging().bucket(bucket).key(key);
                async move { Ok(request.send().await?) }
            })
            .await?;
        let mut tags: Vec<(String, String)> =
            output.tag_set().iter().map(|t| (t.key().to_owned(), t.value().to_owned())).collect();
        tags.sort();
        Ok(tags)
    }

    /// Replace an object's tags; an empty list removes them all.
    pub async fn set_tags(&self, bucket: &str, key: &str, tags: &[(String, String)]) -> Result<()> {
        if tags.is_empty() {
            return self
                .with_bucket(bucket, |client| {
                    let request = client.delete_object_tagging().bucket(bucket).key(key);
                    async move {
                        request.send().await?;
                        Ok(())
                    }
                })
                .await;
        }
        let tag_set = tags
            .iter()
            .map(|(k, v)| Tag::builder().key(k).value(v).build().map_err(|e| Error::invalid(e.to_string())))
            .collect::<Result<Vec<_>>>()?;
        let tagging =
            Tagging::builder().set_tag_set(Some(tag_set)).build().map_err(|e| Error::invalid(e.to_string()))?;
        self.with_bucket(bucket, |client| {
            let request = client.put_object_tagging().bucket(bucket).key(key).tagging(tagging.clone());
            async move {
                request.send().await?;
                Ok(())
            }
        })
        .await
    }

    /// Who owns an object and who has been granted access to it.
    pub async fn acl(&self, bucket: &str, key: &str) -> Result<Acl> {
        let output = self
            .with_bucket(bucket, |client| {
                let request = client.get_object_acl().bucket(bucket).key(key);
                async move { Ok(request.send().await?) }
            })
            .await?;
        Acl::from_sdk(output.owner(), output.grants())
    }

    /// Replace an object's grants. Whoever is left out, the owner included,
    /// loses that access.
    pub async fn set_acl(&self, bucket: &str, key: &str, acl: &Acl) -> Result<()> {
        let policy = acl.to_sdk()?;
        self.with_bucket(bucket, |client| {
            let request = client.put_object_acl().bucket(bucket).key(key).access_control_policy(policy.clone());
            async move {
                request.send().await?;
                Ok(())
            }
        })
        .await
    }

    /// Create a bucket in the connection's region.
    pub async fn create_bucket(&self, name: &str) -> Result<()> {
        let mut request = self.client(&self.default_region).create_bucket().bucket(name);
        if self.endpoint.is_aws() && self.default_region != "us-east-1" {
            request = request.create_bucket_configuration(
                CreateBucketConfiguration::builder()
                    .location_constraint(BucketLocationConstraint::from(self.default_region.as_str()))
                    .build(),
            );
        }
        request.send().await?;
        Ok(())
    }

    /// Delete a bucket, which must be empty.
    pub async fn delete_bucket(&self, name: &str) -> Result<()> {
        self.with_bucket(name, |client| {
            let request = client.delete_bucket().bucket(name);
            async move {
                request.send().await?;
                Ok(())
            }
        })
        .await
    }

    /// Whether any object exists at or below `prefix` (`""` for the whole bucket).
    pub async fn has_objects(&self, bucket: &str, prefix: &str) -> Result<bool> {
        let page = self
            .with_bucket(bucket, |client| {
                let request = client.list_objects_v2().bucket(bucket).prefix(prefix).max_keys(1);
                async move { Ok(request.send().await?) }
            })
            .await?;
        Ok(!page.contents().is_empty())
    }

    /// A folder is a zero-byte object whose key ends in `/`. An object with
    /// that key that has contents is left as it is: it makes the folder show
    /// too, and writing the placeholder would erase it.
    pub async fn create_folder(&self, bucket: &str, prefix: &str) -> Result<()> {
        debug_assert!(prefix.ends_with('/'));
        match self.head(bucket, prefix).await {
            Ok(object) if object.size > 0 => return Ok(()),
            Ok(_) => {}
            // A key that may write but not read can still create folders.
            Err(e) if matches!(e.kind(), ErrorKind::NotFound | ErrorKind::AccessDenied) => {}
            Err(e) => return Err(e),
        }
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
            return self.has_objects(bucket, key).await;
        }
        match self.head(bucket, key).await {
            Ok(_) => Ok(true),
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(false),
            // Keys that may list but not read. An object of exactly this name comes first.
            Err(error) if error.kind() == ErrorKind::AccessDenied => {
                let page = self
                    .with_bucket(bucket, |client| {
                        let request = client.list_objects_v2().bucket(bucket).prefix(key).max_keys(1);
                        async move { Ok(request.send().await?) }
                    })
                    .await?;
                Ok(page.contents().first().and_then(|object| object.key()) == Some(key))
            }
            Err(error) => Err(error),
        }
    }

    /// A link anyone can use to download `key` until it expires.
    pub async fn presign(&self, bucket: &str, key: &str, expires: Duration) -> Result<String> {
        let config = PresigningConfig::expires_in(expires).map_err(|e| Error::invalid(e.to_string()))?;
        let request = self.client_for(bucket).get_object().bucket(bucket).key(key).presigned(config).await?;
        Ok(request.uri().to_owned())
    }

    /// Check that the credentials work by listing buckets. Keys limited to
    /// some buckets may not do that; then listing `probe` is enough.
    pub async fn verify(&self, probe: Option<&str>) -> Result<()> {
        match (self.list_buckets().await, probe) {
            (Err(e), Some(bucket)) if e.kind() == ErrorKind::AccessDenied => {
                self.in_time(self.has_objects(bucket, "")).await.map(drop)
            }
            (result, _) => result.map(drop),
        }
    }

    /// Upload `body` as `key` in one request, with these headers and custom
    /// metadata. `body` must be re-readable: each attempt sends a fresh copy.
    pub(crate) async fn put(
        &self,
        bucket: &str,
        key: &str,
        metadata: &ObjectMetadata,
        body: ByteStream,
        length: u64,
    ) -> Result<()> {
        let body = body.into_inner();
        self.with_bucket(bucket, |client| {
            let attempt = body.try_clone();
            let request =
                with_metadata!(client.put_object().bucket(bucket).key(key), metadata).content_length(length as i64);
            async move {
                let attempt = attempt.ok_or_else(|| Error::invalid("The file can't be read again"))?;
                request.body(ByteStream::new(attempt)).send().await?;
                Ok(())
            }
        })
        .await
    }

    /// The contents of `key`, as they arrive. Only their start has to come [in time](Session::in_time).
    pub(crate) async fn get(&self, bucket: &str, key: &str) -> Result<ByteStream> {
        Ok(self.in_time(self.get_object(bucket, key)).await?.body)
    }

    /// The contents of `key` as they arrive, with the headers and custom
    /// metadata it is served with.
    pub(crate) async fn get_with_metadata(&self, bucket: &str, key: &str) -> Result<(ByteStream, ObjectMetadata)> {
        let output = self.get_object(bucket, key).await?;
        let metadata = metadata_of!(output);
        Ok((output.body, metadata))
    }

    async fn get_object(&self, bucket: &str, key: &str) -> Result<GetObjectOutput> {
        self.with_bucket(bucket, |client| {
            let request = client.get_object().bucket(bucket).key(key);
            async move { Ok(request.send().await?) }
        })
        .await
    }

    /// Start a multipart upload of `key` with these headers and tags.
    pub(crate) async fn start_multipart(
        &self,
        bucket: &str,
        key: &str,
        metadata: &ObjectMetadata,
        tags: &[(String, String)],
    ) -> Result<Multipart> {
        let output = self
            .with_bucket(bucket, |client| {
                let request = with_metadata!(client.create_multipart_upload().bucket(bucket).key(key), metadata)
                    .set_tagging((!tags.is_empty()).then(|| tagging_query(tags)));
                async move { Ok(request.send().await?) }
            })
            .await?;
        let upload_id = output.upload_id().ok_or_else(|| Error::invalid("No upload id returned"))?.to_owned();
        Ok(Multipart { client: self.client_for(bucket), bucket: bucket.to_owned(), key: key.to_owned(), upload_id })
    }
}

/// A multipart upload that is open on the server, where its parts take up
/// storage until it ends. Parts go up with [`Multipart::upload_part`] or
/// [`Multipart::copy_part`]; [`Multipart::finish`] ends it. It can't be
/// cloned, so whoever ends it knows that no part is being sent any more.
pub(crate) struct Multipart {
    client: aws_sdk_s3::Client,
    bucket: String,
    key: String,
    upload_id: String,
}

impl Multipart {
    pub(crate) async fn upload_part(&self, number: i32, body: ByteStream, length: u64) -> Result<CompletedPart> {
        let output = self
            .client
            .upload_part()
            .bucket(&self.bucket)
            .key(&self.key)
            .upload_id(&self.upload_id)
            .part_number(number)
            .content_length(length as i64)
            .body(body)
            .send()
            .await?;
        Ok(CompletedPart::builder().set_e_tag(output.e_tag().map(str::to_owned)).part_number(number).build())
    }

    async fn copy_part(&self, number: i32, source: &str, bytes: RangeInclusive<u64>) -> Result<CompletedPart> {
        let output = self
            .client
            .upload_part_copy()
            .bucket(&self.bucket)
            .key(&self.key)
            .upload_id(&self.upload_id)
            .part_number(number)
            .copy_source(source)
            .copy_source_range(format!("bytes={}-{}", bytes.start(), bytes.end()))
            .send()
            .await?;
        let etag = output.copy_part_result().and_then(|r| r.e_tag()).map(str::to_owned);
        Ok(CompletedPart::builder().set_e_tag(etag).part_number(number).build())
    }

    /// End the upload: complete it from `parts`, or abort it when they
    /// failed or it can't be completed.
    pub(crate) async fn finish(self, parts: Result<Vec<CompletedPart>>) -> Result<()> {
        let completed = match parts {
            Ok(parts) => self.complete(parts).await,
            Err(error) => Err(error),
        };
        if completed.is_err() {
            // What went wrong first is what the user needs to know. When the upload was completed and only the
            // answer got lost, it is no longer open: the abort is refused and the object stays.
            let _ = tokio::time::timeout(ABORT_LIMIT, self.abort()).await;
        }
        completed
    }

    async fn abort(&self) -> Result<()> {
        self.client
            .abort_multipart_upload()
            .bucket(&self.bucket)
            .key(&self.key)
            .upload_id(&self.upload_id)
            .send()
            .await?;
        Ok(())
    }

    async fn complete(&self, mut parts: Vec<CompletedPart>) -> Result<()> {
        parts.sort_by_key(|p| p.part_number());
        self.client
            .complete_multipart_upload()
            .bucket(&self.bucket)
            .key(&self.key)
            .upload_id(&self.upload_id)
            .multipart_upload(CompletedMultipartUpload::builder().set_parts(Some(parts)).build())
            .send()
            .await?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pairs(list: &[(&str, &str)]) -> Vec<(String, String)> {
        list.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect()
    }

    /// A session whose endpoint answers every request with `answer(region)`,
    /// given the region the request was signed for.
    fn session_answered_by(answer: impl Fn(&str) -> &'static str + Send + Sync + 'static) -> Session {
        use std::io::{BufRead, BufReader, Write};

        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let mut connection = Connection::new("test", crate::config::Provider::Custom);
        connection.endpoint = format!("http://{}", listener.local_addr().unwrap());
        connection.path_style = true;
        connection.region = "us-east-1".into();
        let answer = std::sync::Arc::new(answer);
        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let (mut stream, answer) = (stream.unwrap(), answer.clone());
                std::thread::spawn(move || {
                    let head = BufReader::new(&stream).lines().map(Result::unwrap).take_while(|line| !line.is_empty());
                    let head = head.collect::<Vec<_>>().join("\n");
                    let scope = head.split("Credential=").nth(1).expect("the request is signed");
                    let region = scope.split('/').nth(2).expect("the scope names a region");
                    let _ = stream.write_all(answer(region).as_bytes());
                });
            }
        });
        let credentials =
            Credentials { access_key_id: "key".into(), secret_access_key: "secret".into(), session_token: None };
        Session::new(&connection, credentials).unwrap()
    }

    const IN_EU_WEST_1: &str = "HTTP/1.1 301 Moved Permanently\r\nx-amz-bucket-region: eu-west-1\r\n\
        content-length: 0\r\nconnection: close\r\n\r\n";
    const EMPTY_LISTING: &str =
        "HTTP/1.1 200 OK\r\ncontent-length: 20\r\nconnection: close\r\n\r\n<ListBucketResult />";

    #[test]
    fn requests_redirected_at_the_same_time_all_find_the_region() {
        // The bucket's region is unknown, or has changed since it was saved.
        for saved in [None, Some("ap-south-1")] {
            // Holds both first requests until both have arrived, so neither can profit from the other's redirect.
            let both_sent = std::sync::Barrier::new(2);
            let learned = std::sync::Arc::new(Mutex::new(Vec::new()));
            let session = session_answered_by(move |region| {
                if region == "eu-west-1" {
                    return EMPTY_LISTING;
                }
                both_sent.wait();
                IN_EU_WEST_1
            })
            .on_region_learned({
                let learned = learned.clone();
                move |bucket, region| learned.lock().unwrap().push(format!("{bucket} in {region}"))
            });
            session.bucket_regions.lock().unwrap().extend(saved.map(|region| ("far".into(), region.into())));
            let (first, second) = crate::runtime()
                .block_on(async { tokio::join!(session.has_objects("far", ""), session.has_objects("far", "")) });
            assert_eq!((first.unwrap(), second.unwrap()), (false, false));
            assert_eq!(*learned.lock().unwrap(), ["far in eu-west-1"], "told once, {saved:?} saved");
        }
    }

    #[test]
    fn a_wrong_region_hint_is_tried_once() {
        let asked = std::sync::Arc::new(Mutex::new(Vec::new()));
        let mut session = session_answered_by({
            let asked = asked.clone();
            move |region| {
                asked.lock().unwrap().push(region.to_owned());
                IN_EU_WEST_1
            }
        });
        let regions_tried = |session: &Session| {
            let error = crate::runtime().block_on(session.has_objects("far", "")).unwrap_err();
            assert_eq!(error.kind(), ErrorKind::WrongRegion);
            std::mem::take(&mut *asked.lock().unwrap())
        };
        assert_eq!(regions_tried(&session), ["us-east-1", "eu-west-1"]);
        // From now on the hint is what was tried already.
        assert_eq!(regions_tried(&session), ["eu-west-1"]);
        // So it is when it names the default region.
        session.bucket_regions.lock().unwrap().clear();
        session.default_region = "eu-west-1".into();
        assert_eq!(regions_tried(&session), ["eu-west-1"]);
    }

    #[test]
    fn custom_metadata_rules() {
        assert!(validate_custom_metadata(&pairs(&[("owner", "cyph"), ("build-id", "42")])).is_ok());
        assert!(validate_custom_metadata(&pairs(&[("", "x")])).is_err());
        assert!(validate_custom_metadata(&pairs(&[("has space", "x")])).is_err());
        assert!(validate_custom_metadata(&pairs(&[("Owner", "a"), ("owner", "b")])).is_err());
        assert!(validate_custom_metadata(&pairs(&[("note", "olá")])).is_err());
        assert!(validate_custom_metadata(&pairs(&[("big", &"x".repeat(2100))])).is_err());
    }

    #[test]
    fn tag_rules() {
        assert!(validate_tags(&pairs(&[("env", "prod"), ("team", "")])).is_ok());
        assert!(validate_tags(&pairs(&[("aws:x", "y")])).is_err());
        assert!(validate_tags(&pairs(&[("a", "1"), ("a", "2")])).is_err());
        let eleven: Vec<_> = (0..11).map(|i| (format!("k{i}"), String::new())).collect();
        assert!(validate_tags(&eleven).is_err());
        assert!(validate_tags(&pairs(&[(&"k".repeat(129), "")])).is_err());
    }

    #[test]
    fn tagging_query_escapes() {
        assert_eq!(tagging_query(&pairs(&[("a b", "c&d"), ("e", "f")])), "a%20b=c%26d&e=f");
    }

    #[test]
    fn link_expiry_rules() {
        use LinkUnit::{Days, Hours, Minutes};
        let parsed = |amount, unit| Ok(LinkExpiry { amount, unit });
        assert_eq!(LinkExpiry::parse(" 90 ", Minutes), parsed(90, Minutes));
        assert_eq!(LinkExpiry::parse("007", Days), parsed(7, Days));
        assert_eq!(LinkExpiry::parse("168", Hours), parsed(168, Hours));
        assert_eq!(LinkExpiry::parse("10080", Minutes), parsed(10080, Minutes));
        assert_eq!(LinkExpiry::parse("7", Days).unwrap().duration(), Duration::from_secs(604_800));
        assert_eq!(LinkExpiry::parse("90", Minutes).unwrap().duration(), Duration::from_secs(5400));
        for not_a_count in ["", " ", "0", "000", "-1", "+5", "1.5", "1e3", "abc", "2h"] {
            assert_eq!(LinkExpiry::parse(not_a_count, Hours), Err(LINK_NOT_A_COUNT), "{not_a_count:?}");
        }
        // One minute past seven days, in every unit, and numbers beyond `u32` and `u64`.
        for (too_long, unit) in [
            ("10081", Minutes),
            ("169", Hours),
            ("8", Days),
            ("4294967295", Days),
            ("4294967296", Minutes),
            ("99999999999999999999999999", Minutes),
        ] {
            assert_eq!(LinkExpiry::parse(too_long, unit), Err(LINK_TOO_LONG), "{too_long} {unit:?}");
        }
        for preset in LinkExpiry::PRESETS {
            assert_eq!(LinkExpiry::parse(&preset.amount.to_string(), preset.unit), Ok(preset));
        }
    }

    #[test]
    fn link_expiry_labels() {
        let label = |amount, unit| LinkExpiry { amount, unit }.label();
        assert_eq!(label(1, LinkUnit::Minutes), "1 minute");
        assert_eq!(label(90, LinkUnit::Minutes), "90 minutes");
        assert_eq!(label(1, LinkUnit::Hours), "1 hour");
        assert_eq!(label(1, LinkUnit::Days), "1 day");
        assert_eq!(label(3, LinkUnit::Days), "3 days");
    }
}
