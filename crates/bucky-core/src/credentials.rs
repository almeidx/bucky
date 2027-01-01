//! Access keys. The system keyring holds them by default (the UI talks to it,
//! since GPUI owns the platform keyring API); [`PlaintextStore`] is the opt-in
//! fallback for systems without one.

use std::collections::BTreeMap;
use std::fmt;
use std::io;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

use crate::error::{Error, Result};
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
        f.debug_struct("Credentials").field("access_key_id", &self.masked_access_key()).finish_non_exhaustive()
    }
}

impl Credentials {
    /// The first and last four characters, enough to tell keys apart.
    fn masked_access_key(&self) -> String {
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
        Some(Self { access_key_id, secret_access_key: secret.secret_access_key, session_token: secret.session_token })
    }
}

/// `credentials.toml`: keys for connections whose owner chose not to use the
/// keyring, readable only by the user.
pub struct PlaintextStore {
    path: std::path::PathBuf,
}

#[derive(Default, Serialize, Deserialize)]
struct PlaintextFile {
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    connections: BTreeMap<String, SavedKeys>,
    /// What the file holds under names that Bucky doesn't know, misspelled or
    /// from a newer version. Kept so that a save doesn't lose it. It can hold
    /// secrets, so neither type here has a `Debug`.
    #[serde(flatten)]
    unknown: toml::Table,
}

#[derive(Serialize, Deserialize)]
struct SavedKeys {
    #[serde(flatten)]
    keys: Credentials,
    /// See [`PlaintextFile::unknown`].
    #[serde(flatten)]
    unknown: toml::Table,
}

impl PlaintextStore {
    pub fn new(paths: &AppPaths) -> Self {
        Self { path: paths.credentials_file() }
    }

    fn read(&self) -> Result<PlaintextFile> {
        match paths::read_optional(&self.path).map_err(|e| Error::io("read", &self.path, e))? {
            Some(text) => toml::from_str(&text).map_err(|e| Error::io("read", &self.path, problem(&text, &e))),
            None => Ok(PlaintextFile::default()),
        }
    }

    fn write(&self, file: &PlaintextFile) -> Result<()> {
        let written = if file.connections.is_empty() && file.unknown.is_empty() {
            match std::fs::remove_file(&self.path) {
                Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error),
                _ => Ok(()),
            }
        } else {
            let text = toml::to_string(file).map_err(|e| Error::io("write", &self.path, e))?;
            paths::write_private(&self.path, text.as_bytes())
        };
        written.map_err(|e| Error::io("write", &self.path, e))
    }

    pub fn load(&self, connection_id: &str) -> Result<Option<Credentials>> {
        Ok(self.read()?.connections.remove(connection_id).map(|saved| saved.keys))
    }

    pub fn store(&self, connection_id: &str, credentials: &Credentials) -> Result<()> {
        self.edit(|file| {
            let unknown = file.connections.remove(connection_id).map(|saved| saved.unknown).unwrap_or_default();
            file.connections.insert(connection_id.to_owned(), SavedKeys { keys: credentials.clone(), unknown });
            true
        })
    }

    pub fn delete(&self, connection_id: &str) -> Result<()> {
        self.edit(|file| file.connections.remove(connection_id).is_some())
    }

    /// Read, change and write back the file, one change at a time; `change`
    /// says whether it changed anything.
    fn edit(&self, change: impl FnOnce(&mut PlaintextFile) -> bool) -> Result<()> {
        static EDITS: Mutex<()> = Mutex::new(());
        let _one_at_a_time = EDITS.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        let mut file = self.read()?;
        if change(&mut file) { self.write(&file) } else { Ok(()) }
    }
}

/// What to tell the user when `text` can't be used, without anything from it,
/// because that may be a secret. An error's `Display` quotes the line. Its
/// message doesn't when the file isn't TOML. In `toml` 1.2 those are fixed texts,
/// except two that are built at run time and don't contain text of the file
/// either: one names the type of a value that a dotted key can't extend, the
/// other what is expected in a date or time. When a value doesn't fit its field,
/// serde quotes it, so then only the name of a missing field is passed on.
fn problem(text: &str, error: &toml::de::Error) -> String {
    let syntax = toml::de::DeTable::parse(text).err();
    let error = syntax.as_ref().unwrap_or(error);
    let place = match error.span().filter(|span| span.end > 0) {
        Some(span) => {
            let line = text.bytes().take(span.start).filter(|&byte| byte == b'\n').count() + 1;
            // Something left open can be reported after the last line.
            let line = line.min(text.lines().count());
            format!("there is a problem on line {line}, or in the table that starts there")
        }
        // As for some of the too large numbers under unknown names.
        None => "there is a problem in the file".to_owned(),
    };
    let reason = error.message();
    if syntax.is_some() || reason.starts_with("missing field") { format!("{place}: {reason}") } else { place }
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
    fn debug_output_masks_the_key_and_hides_the_secret() {
        let c = creds(Some("token"));
        let shown = format!("{c:?}");
        assert!(shown.contains("AKIA…1234"), "{shown}");
        assert!(!shown.contains("secret") && !shown.contains("token") && !shown.contains("EXAMPLE"), "{shown}");
        let short = Credentials { access_key_id: "abc".into(), ..c };
        assert!(format!("{short:?}").contains("••••"));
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

    #[test]
    fn plaintext_store_keeps_unknown_names_until_their_entry_goes() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().to_path_buf();
        let paths = AppPaths::rooted(root.join("c"), root.join("s"), root.join("k"));
        let store = PlaintextStore::new(&paths);
        let on_disk = || std::fs::read_to_string(paths.credentials_file()).unwrap();
        let entry = |id: &str, secret: &str| {
            format!("[connections.{id}]\naccess_key_id = \"AKIAEXAMPLE1234\"\nsecret_access_key = \"{secret}\"\n")
        };
        let a_unknown = "sesion_token = \"kept\"\n\n[connections.a.limits]\nuntil = 2026-12-31\n";
        let b = format!("\n{}sesion_token = \"b's\"\n", entry("b", "b"));
        let top_level = "\n[conections.c]\nsecret_access_key = \"c\"\n";
        let old_a = entry("a", "old") + "session_token = \"old\"\n" + a_unknown;
        paths::write_private(&paths.credentials_file(), format!("{old_a}{b}{top_level}").as_bytes()).unwrap();

        // The old session token doesn't belong to the new keys.
        store.store("a", &creds(None)).unwrap();
        assert_eq!(store.load("a").unwrap(), Some(creds(None)));
        assert_eq!(on_disk(), format!("{}{a_unknown}{b}{top_level}", entry("a", "secret")));

        store.delete("a").unwrap();
        assert_eq!(on_disk(), format!("{b}{top_level}").trim_start());
        store.delete("b").unwrap();
        assert_eq!(on_disk(), top_level.trim_start());
        store.store("b", &creds(None)).unwrap();
        assert_eq!(on_disk(), format!("{}{top_level}", entry("b", "secret")));
    }

    #[test]
    fn an_unreadable_file_is_described_without_its_values() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().to_path_buf();
        let paths = AppPaths::rooted(root.join("c"), root.join("s"), root.join("k"));
        let store = PlaintextStore::new(&paths);
        let entry = "\n[connections.a]\naccess_key_id = \"id\"\n";
        for (rest, told) in [
            (
                "secret_access_key = \"98765\nnote = 1",
                "line 4, or in the table that starts there: invalid basic string, expected `\"`",
            ),
            (
                "note = \"\"\"98765\n",
                "line 4, or in the table that starts there: invalid multi-line basic string, expected `\"`",
            ),
            (
                "secret_access_key = hush98765",
                "line 4, or in the table that starts there: string values must be quoted, expected literal string",
            ),
            ("secret_access_key = 98765", "line 2, or in the table that starts there"),
            ("secret_access_key = \"s\"\nnote = 98765432109876543210", "line 5, or in the table that starts there"),
            ("secret_access_key = \"s\"\n[conections.b]\nnote = 9876543210987654321", "there is a problem in the file"),
            (
                "secret_acess_key = \"98765\"",
                "line 2, or in the table that starts there: missing field `secret_access_key`",
            ),
            ("note = 1\nnote = \"98765\"", "line 5, or in the table that starts there: duplicate key"),
        ] {
            paths::write_private(&paths.credentials_file(), format!("{entry}{rest}").as_bytes()).unwrap();
            let message = store.load("a").unwrap_err().to_string();
            assert!(message.ends_with(told) && !message.contains("98765"), "{message}");
        }
    }
}
