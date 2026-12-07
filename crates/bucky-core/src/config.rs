use std::collections::BTreeMap;
use std::io;
use std::path::PathBuf;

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

/// How loading went, for a notice on first start.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum LoadOutcome {
    Loaded,
    /// No configuration yet.
    Fresh,
    /// Connections were copied from the Electron release; their keys must be
    /// entered again because that release encrypted them with Chromium's key.
    ImportedLegacy(usize),
}

impl Config {
    pub fn load(paths: &AppPaths) -> io::Result<(Self, LoadOutcome)> {
        if let Some(text) = paths::read_optional(&paths.config_file())? {
            let config: Self = toml::from_str(&text).map_err(|error| {
                io::Error::new(io::ErrorKind::InvalidData, format!("{}: {error}", paths.config_file().display()))
            })?;
            if config.schema_version > SCHEMA_VERSION {
                return Err(io::Error::new(
                    io::ErrorKind::InvalidData,
                    "config.toml was written by a newer version of Bucky",
                ));
            }
            return Ok((config, LoadOutcome::Loaded));
        }
        if let Some(text) = paths::read_optional(&paths.legacy_config_file())? {
            let connections = import_legacy(&text);
            if !connections.is_empty() {
                let count = connections.len();
                let config = Self { connections, ..Self::default() };
                config.save(paths)?;
                return Ok((config, LoadOutcome::ImportedLegacy(count)));
            }
        }
        Ok((Self::default(), LoadOutcome::Fresh))
    }

    pub fn save(&self, paths: &AppPaths) -> io::Result<()> {
        let text = toml::to_string_pretty(self).map_err(io::Error::other)?;
        paths::write_private(&paths.config_file(), text.as_bytes())
    }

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
        config.save(&paths).unwrap();

        let (loaded, outcome) = Config::load(&paths).unwrap();
        assert_eq!(outcome, LoadOutcome::Loaded);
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
        let (config, outcome) = Config::load(&paths).unwrap();
        assert_eq!(outcome, LoadOutcome::ImportedLegacy(2));
        let r2 = config.connection("9393eabc").unwrap();
        assert_eq!(r2.provider, Provider::CloudflareR2);
        assert!(r2.path_style);
        assert_eq!(r2.pinned_buckets, ["fogdex"]);
        let aws = config.connection("aws1").unwrap();
        assert_eq!(aws.endpoint, "");
        assert!(!aws.path_style);

        let (_, outcome) = Config::load(&paths).unwrap();
        assert_eq!(outcome, LoadOutcome::Loaded);
    }

    #[test]
    fn refuses_newer_schema() {
        let (_dir, paths) = temp_paths();
        paths::write_private(&paths.config_file(), b"schema_version = 99\n").unwrap();
        assert!(Config::load(&paths).is_err());
    }

    #[test]
    fn settings_saved_before_link_expiry_still_load() {
        let (_dir, paths) = temp_paths();
        let old = "schema_version = 1\nconnections = []\n\n[settings]\ntheme = \"dark\"\nparallel_transfers = 2\n";
        paths::write_private(&paths.config_file(), old.as_bytes()).unwrap();
        let (config, outcome) = Config::load(&paths).unwrap();
        assert_eq!(outcome, LoadOutcome::Loaded);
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
