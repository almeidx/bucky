//! Access keys. The system keyring holds them by default (the UI talks to it,
//! since GPUI owns the platform keyring API); [`PlaintextStore`] is the opt-in
//! fallback for systems without one.

use std::collections::BTreeMap;
use std::fmt;
use std::io;

use serde::{Deserialize, Serialize};

use crate::paths::{self, AppPaths};

#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Credentials {
    pub access_key_id: String,
    pub secret_access_key: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub session_token: Option<String>,
}

impl fmt::Debug for Credentials {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Credentials")
            .field("access_key_id", &self.masked_access_key())
            .finish_non_exhaustive()
    }
}

impl Credentials {
    /// The first and last four characters, enough to tell keys apart.
    pub fn masked_access_key(&self) -> String {
        let key = &self.access_key_id;
        if key.chars().count() <= 8 {
            return "••••".to_owned();
        }
        let head: String = key.chars().take(4).collect();
        let tail: String = key.chars().rev().take(4).collect::<Vec<_>>().into_iter().rev().collect();
        format!("{head}…{tail}")
    }

    /// The keyring's password field: the secret, plus the session token when
    /// there is one. The access key id goes in the keyring's user name.
    pub fn keyring_secret(&self) -> Vec<u8> {
        #[derive(Serialize)]
        struct Secret<'a> {
            secret_access_key: &'a str,
            #[serde(skip_serializing_if = "Option::is_none")]
            session_token: Option<&'a str>,
        }
        serde_json::to_vec(&Secret {
            secret_access_key: &self.secret_access_key,
            session_token: self.session_token.as_deref(),
        })
        .expect("serializing two strings cannot fail")
    }

    pub fn from_keyring(access_key_id: String, secret: &[u8]) -> Option<Self> {
        #[derive(Deserialize)]
        struct Secret {
            secret_access_key: String,
            session_token: Option<String>,
        }
        let secret: Secret = serde_json::from_slice(secret).ok()?;
        Some(Self {
            access_key_id,
            secret_access_key: secret.secret_access_key,
            session_token: secret.session_token,
        })
    }
}

/// The keyring entry name for a connection.
pub fn keyring_url(connection_id: &str) -> String {
    format!("bucky://connection/{connection_id}")
}

/// `credentials.toml`: keys for connections whose owner chose not to use the
/// keyring, readable only by the user.
pub struct PlaintextStore {
    path: std::path::PathBuf,
}

#[derive(Default, Serialize, Deserialize)]
struct PlaintextFile {
    #[serde(default)]
    connections: BTreeMap<String, Credentials>,
}

impl PlaintextStore {
    pub fn new(paths: &AppPaths) -> Self {
        Self { path: paths.credentials_file() }
    }

    fn read(&self) -> io::Result<PlaintextFile> {
        match paths::read_optional(&self.path)? {
            Some(text) => toml::from_str(&text).map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e)),
            None => Ok(PlaintextFile::default()),
        }
    }

    fn write(&self, file: &PlaintextFile) -> io::Result<()> {
        if file.connections.is_empty() {
            return match std::fs::remove_file(&self.path) {
                Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error),
                _ => Ok(()),
            };
        }
        let text = toml::to_string(file).map_err(io::Error::other)?;
        paths::write_private(&self.path, text.as_bytes())
    }

    pub fn load(&self, connection_id: &str) -> io::Result<Option<Credentials>> {
        Ok(self.read()?.connections.remove(connection_id))
    }

    pub fn store(&self, connection_id: &str, credentials: &Credentials) -> io::Result<()> {
        let mut file = self.read()?;
        file.connections.insert(connection_id.to_owned(), credentials.clone());
        self.write(&file)
    }

    pub fn delete(&self, connection_id: &str) -> io::Result<()> {
        let mut file = self.read()?;
        if file.connections.remove(connection_id).is_some() {
            self.write(&file)?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn creds(token: Option<&str>) -> Credentials {
        Credentials {
            access_key_id: "AKIAEXAMPLE1234".into(),
            secret_access_key: "secret".into(),
            session_token: token.map(Into::into),
        }
    }

    #[test]
    fn keyring_secret_round_trips() {
        for token in [None, Some("token")] {
            let original = creds(token);
            let restored =
                Credentials::from_keyring(original.access_key_id.clone(), &original.keyring_secret()).unwrap();
            assert_eq!(restored, original);
        }
        assert!(Credentials::from_keyring("id".into(), b"not json").is_none());
    }

    #[test]
    fn masks_and_hides_secret_from_debug() {
        let c = creds(None);
        assert_eq!(c.masked_access_key(), "AKIA…1234");
        assert!(!format!("{c:?}").contains("secret"));
        let short = Credentials { access_key_id: "abc".into(), ..c };
        assert_eq!(short.masked_access_key(), "••••");
    }

    #[test]
    fn plaintext_store_removes_file_when_empty() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().to_path_buf();
        let paths = AppPaths::rooted(root.join("c"), root.join("s"), root.join("k"));
        let store = PlaintextStore::new(&paths);
        assert_eq!(store.load("a").unwrap(), None);
        store.store("a", &creds(None)).unwrap();
        store.store("b", &creds(Some("t"))).unwrap();
        assert_eq!(store.load("b").unwrap(), Some(creds(Some("t"))));
        store.delete("a").unwrap();
        store.delete("b").unwrap();
        assert!(!paths.credentials_file().exists());
    }
}
