use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

/// Where Bucky keeps its files.
#[derive(Debug, Clone)]
pub struct AppPaths {
    /// Connections and settings (`config.toml`), and the plaintext credential
    /// fallback (`credentials.toml`).
    pub config_dir: PathBuf,
    /// Window session (`session.json`).
    pub state_dir: PathBuf,
    /// Files downloaded only to be opened with, or dragged to, another application.
    pub cache_dir: PathBuf,
}

impl AppPaths {
    /// The platform's per-user directories, each with a `bucky` subdirectory.
    pub fn platform() -> io::Result<Self> {
        let missing = || io::Error::new(io::ErrorKind::NotFound, "no home directory");
        let config = dirs::config_dir().ok_or_else(missing)?;
        let state = dirs::state_dir().or_else(dirs::data_local_dir).ok_or_else(missing)?;
        let cache = dirs::cache_dir().ok_or_else(missing)?;
        Ok(Self::rooted(config, state, cache))
    }

    pub fn rooted(config: PathBuf, state: PathBuf, cache: PathBuf) -> Self {
        Self { config_dir: config.join("bucky"), state_dir: state.join("bucky"), cache_dir: cache.join("bucky") }
    }

    pub fn config_file(&self) -> PathBuf {
        self.config_dir.join("config.toml")
    }

    pub fn credentials_file(&self) -> PathBuf {
        self.config_dir.join("credentials.toml")
    }

    pub fn session_file(&self) -> PathBuf {
        self.state_dir.join("session.json")
    }

    /// The Electron releases kept their own files one level deeper.
    pub fn legacy_config_file(&self) -> PathBuf {
        self.config_dir.join("bucky").join("config.toml")
    }

    pub fn open_cache_dir(&self) -> PathBuf {
        self.cache_dir.join("open")
    }

    pub fn drag_cache_dir(&self) -> PathBuf {
        self.cache_dir.join("drag")
    }
}

/// Write `contents` to `path` so readers see either the old or the new file,
/// never a partial one. The file and its directory are private to the user.
pub fn write_private(path: &Path, contents: &[u8]) -> io::Result<()> {
    let dir = path.parent().ok_or_else(|| io::Error::other("path has no parent"))?;
    create_private_dir(dir)?;
    static WRITES: AtomicU64 = AtomicU64::new(0);
    let tmp = dir.join(format!(
        ".{}.{}-{}.tmp",
        path.file_name().and_then(|n| n.to_str()).unwrap_or("file"),
        std::process::id(),
        WRITES.fetch_add(1, Ordering::Relaxed)
    ));
    let written = (|| {
        let mut options = fs::OpenOptions::new();
        options.write(true).create(true).truncate(true);
        #[cfg(unix)]
        std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
        let mut file = options.open(&tmp)?;
        file.write_all(contents)?;
        file.sync_all()?;
        fs::rename(&tmp, path)
    })();
    written.inspect_err(|_| {
        let _ = fs::remove_file(&tmp);
    })
}

pub(crate) fn create_private_dir(dir: &Path) -> io::Result<()> {
    let mut builder = fs::DirBuilder::new();
    builder.recursive(true);
    #[cfg(unix)]
    std::os::unix::fs::DirBuilderExt::mode(&mut builder, 0o700);
    builder.create(dir)
}

/// Read a file, treating a missing one as `None`.
pub fn read_optional(path: &Path) -> io::Result<Option<String>> {
    match fs::read_to_string(path) {
        Ok(text) => Ok(Some(text)),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn write_private_replaces_and_restricts() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("nested").join("file.toml");
        write_private(&path, b"one").unwrap();
        write_private(&path, b"two").unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "two");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = fs::metadata(&path).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode, 0o600);
        }
        assert_eq!(fs::read_dir(path.parent().unwrap()).unwrap().count(), 1);
    }
}
