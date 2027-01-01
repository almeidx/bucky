use std::collections::BTreeMap;
use std::fs;
use std::io::{self, Write};
use std::mem;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::paths::{self, AppPaths};
use crate::session::LinkExpiry;

const SCHEMA_VERSION: u32 = 1;

/// A storage provider preset. The preset only fills in defaults; every field
/// stays editable, and requests behave the same whichever preset was chosen.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum Provider {
    #[default]
    Aws,
    CloudflareR2,
    BackblazeB2,
    Wasabi,
    DigitaloceanSpaces,
    Tigris,
    Minio,
    Custom,
}

pub struct ProviderPreset {
    pub name: &'static str,
    /// Shown as the endpoint placeholder; empty means the provider's default.
    pub endpoint_hint: &'static str,
    pub region: &'static str,
    pub path_style: bool,
}

impl Provider {
    /// Every provider, in the order the connection form offers them.
    pub const ALL: [Self; 8] = [
        Self::Aws,
        Self::CloudflareR2,
        Self::BackblazeB2,
        Self::Wasabi,
        Self::DigitaloceanSpaces,
        Self::Tigris,
        Self::Minio,
        Self::Custom,
    ];

    pub fn preset(self) -> &'static ProviderPreset {
        match self {
            Self::Aws => &ProviderPreset {
                name: "Amazon S3",
                endpoint_hint: "Leave empty for AWS",
                region: "us-east-1",
                path_style: false,
            },
            Self::CloudflareR2 => &ProviderPreset {
                name: "Cloudflare R2",
                endpoint_hint: "https://<account-id>.r2.cloudflarestorage.com",
                region: "auto",
                path_style: true,
            },
            Self::BackblazeB2 => &ProviderPreset {
                name: "Backblaze B2",
                endpoint_hint: "https://s3.<region>.backblazeb2.com",
                region: "us-west-004",
                path_style: false,
            },
            Self::Wasabi => &ProviderPreset {
                name: "Wasabi",
                endpoint_hint: "https://s3.<region>.wasabisys.com",
                region: "us-east-1",
                path_style: false,
            },
            Self::DigitaloceanSpaces => &ProviderPreset {
                name: "DigitalOcean Spaces",
                endpoint_hint: "https://<region>.digitaloceanspaces.com",
                region: "nyc3",
                path_style: false,
            },
            Self::Tigris => &ProviderPreset {
                name: "Tigris",
                endpoint_hint: "https://t3.storage.dev",
                region: "auto",
                path_style: false,
            },
            Self::Minio => &ProviderPreset {
                name: "MinIO",
                endpoint_hint: "http://localhost:9000",
                region: "us-east-1",
                path_style: true,
            },
            Self::Custom => &ProviderPreset {
                name: "Other S3-compatible",
                endpoint_hint: "https://s3.example.com",
                region: "us-east-1",
                path_style: true,
            },
        }
    }
}

/// One storage account. Secrets are not part of it; see [`crate::credentials`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Connection {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub provider: Provider,
    /// Empty for AWS, which derives the endpoint from the region.
    #[serde(default)]
    pub endpoint: String,
    /// Empty for the provider preset's region; see [`Connection::effective_region`].
    #[serde(default)]
    pub region: String,
    #[serde(default)]
    pub path_style: bool,
    /// Extra PEM certificates to trust, for endpoints with a private CA.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ca_bundle: Option<PathBuf>,
    /// Buckets opened by name, for keys that may not list buckets.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub pinned_buckets: Vec<String>,
    /// Regions learned from redirects, so later requests go straight there.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub bucket_regions: BTreeMap<String, String>,
}

impl Connection {
    pub fn new(name: impl Into<String>, provider: Provider) -> Self {
        Self {
            id: uuid::Uuid::new_v4().to_string(),
            name: name.into(),
            provider,
            endpoint: String::new(),
            region: String::new(),
            path_style: provider.preset().path_style,
            ca_bundle: None,
            pinned_buckets: Vec::new(),
            bucket_regions: BTreeMap::new(),
        }
    }

    /// Add `bucket` to the buckets opened by name; `false` if it was there.
    pub fn pin(&mut self, bucket: String) -> bool {
        if self.pinned_buckets.contains(&bucket) {
            return false;
        }
        self.pinned_buckets.push(bucket);
        self.pinned_buckets.sort();
        true
    }

    /// Drop `bucket` from the buckets opened by name; `false` if it wasn't there.
    pub fn unpin(&mut self, bucket: &str) -> bool {
        let before = self.pinned_buckets.len();
        self.pinned_buckets.retain(|b| b != bucket);
        self.pinned_buckets.len() != before
    }

    /// The region requests are signed for when a bucket's own is not known.
    pub fn effective_region(&self) -> &str {
        match self.region.trim() {
            "" => self.provider.preset().region,
            region => region,
        }
    }

    /// The endpoint host, for labels; the name of the provider for AWS.
    pub fn endpoint_label(&self) -> String {
        let endpoint = self.endpoint.trim();
        if endpoint.is_empty() {
            return format!("{} · {}", self.provider.preset().name, self.effective_region());
        }
        let without_scheme = endpoint.split_once("://").map_or(endpoint, |(_, rest)| rest);
        without_scheme.trim_end_matches('/').to_owned()
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum ThemeMode {
    #[default]
    System,
    Light,
    Dark,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Settings {
    pub theme: ThemeMode,
    /// Where downloads go without asking. `None` asks every time.
    pub download_dir: Option<PathBuf>,
    /// Files uploaded or downloaded at once, across all transfers.
    pub parallel_transfers: usize,
    /// How long the last copied link works; the Copy link dialog opens with it.
    pub link_expiry: LinkExpiry,
}

impl Default for Settings {
    fn default() -> Self {
        Self { theme: ThemeMode::System, download_dir: None, parallel_transfers: 4, link_expiry: LinkExpiry::default() }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Config {
    #[serde(default = "schema_version")]
    pub schema_version: u32,
    #[serde(default)]
    pub settings: Settings,
    #[serde(default)]
    pub connections: Vec<Connection>,
}

fn schema_version() -> u32 {
    SCHEMA_VERSION
}

impl Default for Config {
    fn default() -> Self {
        Self { schema_version: SCHEMA_VERSION, settings: Settings::default(), connections: Vec::new() }
    }
}

impl Config {
    pub fn connection(&self, id: &str) -> Option<&Connection> {
        self.connections.iter().find(|c| c.id == id)
    }

    pub fn connection_mut(&mut self, id: &str) -> Option<&mut Connection> {
        self.connections.iter_mut().find(|c| c.id == id)
    }

    /// Insert `connection`, or replace the one with the same id in place.
    pub fn upsert(&mut self, connection: Connection) {
        match self.connection_mut(&connection.id) {
            Some(existing) => *existing = connection,
            None => self.connections.push(connection),
        }
    }

    pub fn remove(&mut self, id: &str) -> Option<Connection> {
        let index = self.connections.iter().position(|c| c.id == id)?;
        Some(self.connections.remove(index))
    }
}

/// What is known about `config.toml`, which decides what a save may do to it
/// and what the user is told.
#[derive(Debug)]
enum FileState {
    /// Missing, or its settings are in use: a save replaces it.
    Replaceable,
    /// This many connections were copied from the Electron release; their keys
    /// must be entered again because that release encrypted them with
    /// Chromium's key. There was no file yet: a save writes it.
    ImportedLegacy(usize),
    /// Holds something this version can't use. The first save copies it to
    /// `keep_as` before replacing it; `copy_error` says why that failed.
    Unusable { error: String, keep_as: PathBuf, copy_error: Option<String> },
    /// Was unusable, and is now safe in `kept_as`: a save replaces it.
    Kept { error: String, kept_as: PathBuf },
    /// Couldn't be read at all, which may pass, so the settings in it may be
    /// fine: it is never written to.
    Unread { error: String },
}

/// Why settings could not be saved.
#[derive(Debug)]
pub enum NotSaved {
    /// Saving would have lost the settings in the old file; [`ConfigFile::notice`]
    /// has the text for the user.
    Refused,
    Write(io::Error),
}

/// `config.toml`, from the moment it was loaded.
#[derive(Debug)]
pub struct ConfigFile {
    path: PathBuf,
    state: FileState,
}

impl ConfigFile {
    /// Read the settings. Without a `config.toml`, start with the connections
    /// of the Electron release, if there are any; with one that is no use,
    /// start with the defaults. This writes nothing.
    pub fn load(paths: &AppPaths) -> (Config, Self) {
        let path = paths.config_file();
        let (config, state) = match read(&path) {
            Ok(Some(text)) => match parse(&text) {
                Ok(config) => (config, FileState::Replaceable),
                Err(error) => (Config::default(), unusable(&path, error)),
            },
            Ok(None) => load_legacy(&paths.legacy_config_file()),
            // Not UTF-8: reading it again gives the same.
            Err(error) if error.kind() == io::ErrorKind::InvalidData => {
                (Config::default(), unusable(&path, error.to_string()))
            }
            Err(error) => (Config::default(), unread(&path, &error)),
        };
        (config, Self { path, state })
    }

    /// What to tell the user about their settings as things are now. A save
    /// can change it.
    pub fn notice(&self) -> Option<String> {
        match &self.state {
            FileState::Replaceable => None,
            FileState::ImportedLegacy(count) => Some(format!(
                "Imported {} from the previous version. Enter the access keys again to use them.",
                crate::format::plural(*count as u64, "connection", "connections")
            )),
            FileState::Unusable { error, keep_as, copy_error: None } => Some(format!(
                "Your settings could not be read, so Bucky started without them. The first time something is saved, \
                 your old settings are kept as {}.\n\n{error}",
                keep_as.display()
            )),
            FileState::Unusable { keep_as, copy_error: Some(error), .. } => Some(format!(
                "Your changes to settings and connections are not saved, because your old settings could not be kept \
                 as {}: {error}",
                keep_as.display()
            )),
            FileState::Kept { error, kept_as } => {
                Some(format!("Your old settings could not be read. They are kept as {}.\n\n{error}", kept_as.display()))
            }
            FileState::Unread { error } => Some(format!(
                "Your settings could not be read, so Bucky started without them. To keep them safe, connections, \
                 settings and open tabs are not saved until Bucky is started again and can read them. Access keys \
                 you enter are still stored.\n\n{error}"
            )),
        }
    }

    /// Whether the settings are an import, which nothing has saved yet right
    /// after loading.
    pub fn is_import(&self) -> bool {
        matches!(self.state, FileState::ImportedLegacy(_))
    }

    /// Right after loading: whether there are settings that Bucky has to start
    /// without.
    pub fn started_without(&self) -> bool {
        matches!(self.state, FileState::Unusable { .. } | FileState::Unread { .. })
    }

    /// Write `config`, unless that would lose settings Bucky could not read.
    pub fn save(&mut self, config: &Config) -> Result<(), NotSaved> {
        match &mut self.state {
            FileState::Replaceable | FileState::ImportedLegacy(_) | FileState::Kept { .. } => {}
            FileState::Unusable { error, keep_as, copy_error } => match keep_copy(&self.path, keep_as) {
                Ok(true) => {
                    self.state = FileState::Kept { error: mem::take(error), kept_as: mem::take(keep_as) };
                }
                Ok(false) => self.state = FileState::Replaceable,
                Err(failed) => {
                    *copy_error = Some(failed.to_string());
                    return Err(NotSaved::Refused);
                }
            },
            FileState::Unread { .. } => return Err(NotSaved::Refused),
        }
        let text = toml::to_string_pretty(config).map_err(|error| NotSaved::Write(io::Error::other(error)))?;
        paths::write_private(&self.path, text.as_bytes()).map_err(NotSaved::Write)
    }
}

/// Read a file, treating a missing one as `None`, but not a link to a missing
/// one: that may be on a disk that is not mounted yet.
fn read(path: &Path) -> io::Result<Option<String>> {
    match paths::read_optional(path)? {
        None if is_link(path) => Err(dangling()),
        text => Ok(text),
    }
}

fn is_link(path: &Path) -> bool {
    fs::symlink_metadata(path).is_ok_and(|found| found.is_symlink())
}

fn dangling() -> io::Error {
    io::Error::new(io::ErrorKind::NotFound, "it is a link to a file that is not there")
}

fn parse(text: &str) -> Result<Config, String> {
    let config: Config = toml::from_str(text).map_err(|error| error.to_string().trim_end().to_owned())?;
    if config.schema_version > SCHEMA_VERSION {
        return Err("config.toml was written by a newer version of Bucky".to_owned());
    }
    Ok(config)
}

fn unusable(path: &Path, error: String) -> FileState {
    FileState::Unusable { error, keep_as: free_name(path), copy_error: None }
}

fn unread(path: &Path, error: &io::Error) -> FileState {
    FileState::Unread { error: format!("{}: {error}", path.display()) }
}

/// The first of `config.toml.unreadable`, `config.toml.unreadable.2`, … that is not taken.
fn free_name(path: &Path) -> PathBuf {
    let mut name = path.with_extension("toml.unreadable");
    let mut n = 2;
    while fs::symlink_metadata(&name).is_ok() {
        name = path.with_extension(format!("toml.unreadable.{n}"));
        n += 1;
    }
    name
}

/// Copy `path` to `keep_as`, or to the next free name if that was taken since;
/// `false` if the user moved it away and there is nothing left to keep. A copy
/// and not a rename, so that `config.toml` is there at all times, even when
/// writing the new one fails.
fn keep_copy(path: &Path, keep_as: &mut PathBuf) -> io::Result<bool> {
    let contents = match fs::read(path) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            return if is_link(path) { Err(dangling()) } else { Ok(false) };
        }
        read => read?,
    };
    let mut options = fs::OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    let mut file = loop {
        match options.open(&*keep_as) {
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => *keep_as = free_name(path),
            opened => break opened?,
        }
    };
    file.write_all(&contents).and_then(|()| file.sync_all()).inspect_err(|_| {
        let _ = fs::remove_file(keep_as);
    })?;
    Ok(true)
}

fn load_legacy(path: &Path) -> (Config, FileState) {
    let connections = match read(path) {
        Ok(text) => import_legacy(&text.unwrap_or_default()),
        // Not UTF-8, so there is nothing to import from it.
        Err(error) if error.kind() == io::ErrorKind::InvalidData => Vec::new(),
        // Saving now would end the import for good.
        Err(error) => return (Config::default(), unread(path, &error)),
    };
    let state = match connections.len() {
        0 => FileState::Replaceable,
        count => FileState::ImportedLegacy(count),
    };
    (Config { connections, ..Config::default() }, state)
}

/// The connection fields of the Electron release's `config.toml`. Anything
/// that does not parse is skipped rather than failing the whole import.
fn import_legacy(text: &str) -> Vec<Connection> {
    #[derive(Deserialize)]
    struct LegacyConfig {
        #[serde(default)]
        connections: Vec<toml::Value>,
    }
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct LegacyConnection {
        id: String,
        display_name: String,
        #[serde(default)]
        provider: String,
        #[serde(default)]
        endpoint: String,
        #[serde(default)]
        region: String,
        #[serde(default)]
        addressing: String,
        #[serde(default)]
        custom_ca_bundle_path: Option<PathBuf>,
        #[serde(default)]
        pinned_buckets: Vec<String>,
        #[serde(default)]
        bucket_regions: BTreeMap<String, String>,
    }

    let Ok(legacy) = toml::from_str::<LegacyConfig>(text) else {
        return Vec::new();
    };
    legacy
        .connections
        .into_iter()
        .filter_map(|value| value.try_into::<LegacyConnection>().ok())
        .map(|old| {
            let provider = match old.provider.as_str() {
                "aws-s3" => Provider::Aws,
                "cloudflare-r2" => Provider::CloudflareR2,
                "backblaze-b2" => Provider::BackblazeB2,
                "wasabi" => Provider::Wasabi,
                "digitalocean-spaces" => Provider::DigitaloceanSpaces,
                "tigris" => Provider::Tigris,
                "minio" => Provider::Minio,
                _ => Provider::Custom,
            };
            let endpoint = if provider == Provider::Aws && is_default_aws_endpoint(&old.endpoint) {
                String::new()
            } else {
                old.endpoint.trim().to_owned()
            };
            Connection {
                id: old.id,
                name: old.display_name,
                provider,
                endpoint,
                region: old.region.trim().to_owned(),
                path_style: old.addressing == "path",
                ca_bundle: old.custom_ca_bundle_path,
                pinned_buckets: old.pinned_buckets,
                bucket_regions: old.bucket_regions,
            }
        })
        .collect()
}

fn is_default_aws_endpoint(endpoint: &str) -> bool {
    let endpoint = endpoint.trim().trim_end_matches('/');
    endpoint.is_empty() || endpoint.eq_ignore_ascii_case("https://s3.amazonaws.com")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::session::LinkUnit;

    fn temp_paths() -> (tempfile::TempDir, AppPaths) {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().to_path_buf();
        let paths = AppPaths::rooted(root.join("config"), root.join("state"), root.join("cache"));
        (dir, paths)
    }

    #[test]
    fn round_trips_through_disk() {
        let (_dir, paths) = temp_paths();
        let mut config = Config::default();
        let mut connection = Connection::new("Archive", Provider::CloudflareR2);
        connection.endpoint = "https://acct.r2.cloudflarestorage.com".into();
        connection.pinned_buckets.push("photos".into());
        connection.bucket_regions.insert("logs".into(), "eu-west-1".into());
        config.settings.link_expiry = LinkExpiry { amount: 90, unit: LinkUnit::Minutes };
        config.upsert(connection.clone());
        let (_, mut file) = ConfigFile::load(&paths);
        // Nothing to say on the very first start.
        assert_eq!(file.notice(), None);
        file.save(&config).unwrap();

        let (loaded, file) = ConfigFile::load(&paths);
        assert_eq!(file.notice(), None);
        assert!(!file.started_without());
        assert_eq!(loaded, config);
    }

    #[test]
    fn imports_electron_connections_once() {
        let (_dir, paths) = temp_paths();
        let legacy = r#"
schemaVersion = 2
rowSoftCeiling = 250000

[[connections]]
id = "9393eabc"
displayName = "Fogdex"
provider = "cloudflare-r2"
endpoint = "https://acct.r2.cloudflarestorage.com"
region = "auto"
addressing = "path"
pinnedBuckets = [ "fogdex" ]
secretStorage = "safeStorage"

[connections.bucketRegions]

[connections.safeStorageSecret]
version = 1
ciphertext = "abc"

[[connections]]
id = "aws1"
displayName = "Prod"
provider = "aws-s3"
endpoint = "https://s3.amazonaws.com"
region = "eu-west-1"
addressing = "virtual"

[[connections]]
displayName = "Broken, no id"
"#;
        paths::write_private(&paths.legacy_config_file(), legacy.as_bytes()).unwrap();
        let (config, mut file) = ConfigFile::load(&paths);
        assert!(file.is_import());
        assert_eq!(config.connections.len(), 2);
        let r2 = config.connection("9393eabc").unwrap();
        assert_eq!(r2.provider, Provider::CloudflareR2);
        assert!(r2.path_style);
        assert_eq!(r2.pinned_buckets, ["fogdex"]);
        let aws = config.connection("aws1").unwrap();
        assert_eq!(aws.endpoint, "");
        assert!(!aws.path_style);

        // Until it is saved, every start imports again.
        assert!(ConfigFile::load(&paths).1.is_import());
        file.save(&config).unwrap();
        let (again, file) = ConfigFile::load(&paths);
        assert_eq!(again, config);
        assert!(!file.is_import());
        assert_eq!(file.notice(), None);
    }

    fn dark() -> Config {
        Config { settings: Settings { theme: ThemeMode::Dark, ..Settings::default() }, ..Config::default() }
    }

    /// Replace `path` with a link to itself: reading it fails, but a rename
    /// over it would work, for root too.
    #[cfg(unix)]
    fn make_unreachable(path: &Path) {
        let _ = fs::remove_file(path);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::os::unix::fs::symlink(path, path).unwrap();
    }

    #[test]
    fn unusable_settings_are_kept_before_the_first_save() {
        let newer = b"schema_version = 99\n".as_slice();
        for old in [newer, b"[[connections]\nid = 1", b"theme = \"caf\xe9\""] {
            let (_dir, paths) = temp_paths();
            let path = paths.config_file();
            let kept = paths.config_dir.join("config.toml.unreadable");
            paths::write_private(&path, old).unwrap();

            let (config, mut file) = ConfigFile::load(&paths);
            assert_eq!(config, Config::default());
            assert!(file.notice().unwrap().contains(&*kept.to_string_lossy()));
            assert!(!kept.exists());
            assert_eq!(fs::read(&path).unwrap(), old);
            assert!(file.started_without());

            file.save(&config).unwrap();
            file.save(&dark()).unwrap();
            assert_eq!(fs::read(&kept).unwrap(), old);
            // Only the first save had something to keep.
            assert_eq!(fs::read_dir(&paths.config_dir).unwrap().count(), 2);
            let (config, file) = ConfigFile::load(&paths);
            assert_eq!(config, dark());
            assert_eq!(file.notice(), None);
        }
    }

    #[test]
    fn a_kept_file_is_never_replaced() {
        let (_dir, paths) = temp_paths();
        let kept = |suffix: &str| paths.config_dir.join(format!("config.toml.unreadable{suffix}"));
        paths::write_private(&paths.config_file(), b"third").unwrap();
        fs::write(kept(""), "first").unwrap();
        let (config, mut file) = ConfigFile::load(&paths);
        assert!(file.notice().unwrap().contains(&*kept(".2").to_string_lossy()));

        // Taken between the start and the first save, as by a second Bucky.
        fs::write(kept(".2"), "second").unwrap();
        file.save(&config).unwrap();
        for (suffix, contents) in [("", "first"), (".2", "second"), (".3", "third")] {
            assert_eq!(fs::read_to_string(kept(suffix)).unwrap(), contents);
        }
        // The name told at the start was wrong after all.
        assert!(file.notice().unwrap().contains(&*kept(".3").to_string_lossy()));
    }

    #[test]
    fn keeping_the_old_file_leaves_it_in_place_and_the_copy_private() {
        let (_dir, paths) = temp_paths();
        let path = paths.config_file();
        fs::create_dir_all(&paths.config_dir).unwrap();
        fs::write(&path, "broken").unwrap();
        let mut kept = free_name(&path);
        assert!(keep_copy(&path, &mut kept).unwrap());
        // Writing the new settings may still fail.
        assert_eq!(fs::read_to_string(&path).unwrap(), "broken");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(fs::metadata(&kept).unwrap().permissions().mode() & 0o777, 0o600);
        }
    }

    #[cfg(unix)]
    #[test]
    fn nothing_is_saved_until_the_old_file_can_be_kept() {
        let (_dir, paths) = temp_paths();
        let path = paths.config_file();
        paths::write_private(&path, b"broken").unwrap();
        let (_, mut file) = ConfigFile::load(&paths);
        let at_start = file.notice();

        make_unreachable(&path);
        assert!(matches!(file.save(&dark()), Err(NotSaved::Refused)));
        assert!(path.is_symlink());
        let refused = file.notice();
        assert_ne!(refused, at_start);

        fs::remove_file(&path).unwrap();
        fs::write(&path, "broken").unwrap();
        file.save(&dark()).unwrap();
        assert_ne!(file.notice(), refused);
        assert_eq!(fs::read_to_string(paths.config_dir.join("config.toml.unreadable")).unwrap(), "broken");
        assert_eq!(ConfigFile::load(&paths).0, dark());
    }

    #[test]
    fn saves_when_the_unusable_file_is_gone() {
        let (_dir, paths) = temp_paths();
        paths::write_private(&paths.config_file(), b"broken").unwrap();
        let (_, mut file) = ConfigFile::load(&paths);
        fs::remove_file(paths.config_file()).unwrap();
        file.save(&dark()).unwrap();
        assert_eq!(file.notice(), None);
        assert_eq!(ConfigFile::load(&paths).0, dark());
    }

    /// A disk or permission problem can pass, and the settings behind it are
    /// then as good as before.
    #[cfg(unix)]
    #[test]
    fn a_file_that_could_not_be_read_is_never_written() {
        let (_dir, paths) = temp_paths();
        let path = paths.config_file();
        make_unreachable(&path);
        let (config, mut file) = ConfigFile::load(&paths);
        assert!(file.notice().is_some());
        assert!(file.started_without());
        assert!(matches!(file.save(&config), Err(NotSaved::Refused)));
        assert!(path.is_symlink());

        fs::remove_file(&path).unwrap();
        ConfigFile::load(&paths).1.save(&dark()).unwrap();
        assert!(matches!(file.save(&config), Err(NotSaved::Refused)));
        assert_eq!(ConfigFile::load(&paths).0, dark());
    }

    /// As when the settings are on a disk that is not mounted yet.
    #[cfg(unix)]
    #[test]
    fn a_link_to_a_missing_file_is_not_replaced() {
        let (dir, paths) = temp_paths();
        let path = paths.config_file();
        let target = dir.path().join("config.toml");
        fs::create_dir_all(&paths.config_dir).unwrap();
        std::os::unix::fs::symlink(&target, &path).unwrap();
        let (config, mut file) = ConfigFile::load(&paths);
        assert!(file.notice().is_some());
        assert!(matches!(file.save(&config), Err(NotSaved::Refused)));

        // The disk goes away between the start and the first save.
        fs::write(&target, "broken").unwrap();
        let (_, mut file) = ConfigFile::load(&paths);
        fs::remove_file(&target).unwrap();
        assert!(matches!(file.save(&config), Err(NotSaved::Refused)));
        assert!(path.is_symlink());
    }

    #[cfg(unix)]
    #[test]
    fn an_import_that_could_not_be_read_is_not_given_up() {
        let (dir, paths) = temp_paths();
        let legacy = paths.legacy_config_file();
        make_unreachable(&legacy);
        let refuses = || {
            let (config, mut file) = ConfigFile::load(&paths);
            assert!(file.notice().is_some());
            assert!(matches!(file.save(&config), Err(NotSaved::Refused)));
            assert!(!paths.config_file().exists());
        };
        refuses();
        fs::remove_file(&legacy).unwrap();
        std::os::unix::fs::symlink(dir.path().join("missing"), &legacy).unwrap();
        refuses();
    }

    #[test]
    fn an_electron_file_with_nothing_to_import_does_not_block_saving() {
        let (_dir, paths) = temp_paths();
        paths::write_private(&paths.legacy_config_file(), b"displayName = \"caf\xe9\"").unwrap();
        let (_, mut file) = ConfigFile::load(&paths);
        assert_eq!(file.notice(), None);
        file.save(&dark()).unwrap();
        assert_eq!(ConfigFile::load(&paths).0, dark());
    }

    #[test]
    fn settings_saved_before_link_expiry_still_load() {
        let (_dir, paths) = temp_paths();
        let old = "schema_version = 1\nconnections = []\n\n[settings]\ntheme = \"dark\"\nparallel_transfers = 2\n";
        paths::write_private(&paths.config_file(), old.as_bytes()).unwrap();
        let (config, file) = ConfigFile::load(&paths);
        assert_eq!(file.notice(), None);
        assert_eq!(config.settings.parallel_transfers, 2);
        assert_eq!(config.settings.link_expiry, LinkExpiry { amount: 1, unit: LinkUnit::Hours });
    }

    #[test]
    fn blank_region_means_the_presets() {
        let mut connection = Connection::new("Archive", Provider::CloudflareR2);
        connection.region = " ".into();
        assert_eq!(connection.effective_region(), "auto");
        assert_eq!(connection.endpoint_label(), "Cloudflare R2 · auto");
        connection.region = "eu-west-1".into();
        assert_eq!(connection.effective_region(), "eu-west-1");
    }
}
