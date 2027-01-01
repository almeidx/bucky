//! The names running jobs write to. The provider and the disk only know the
//! names that are taken already, so a job first claims a name here and then
//! asks whether something has it: whoever comes second sees either the claim
//! or what the first one wrote.

use std::collections::{BTreeMap, HashSet};
use std::ops::Bound;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use crate::error::Error;
use crate::listing::key_label;

/// Everything claimed at the moment. Its lock is never held while another one
/// is taken, nor while anything is asked of the provider or the disk.
#[derive(Clone, Default)]
pub(crate) struct Claims(Arc<Mutex<Held>>);

#[derive(Default)]
struct Held {
    /// By `connection/bucket/key`, where a folder's key ends in `/`.
    objects: BTreeMap<Arc<str>, Writers>,
    paths: HashSet<PathBuf>,
}

/// Who writes to a claimed object or folder.
#[derive(Clone, Copy)]
enum Writers {
    /// One job that needs the name for itself, and for a folder also
    /// everything inside it.
    One,
    /// This many uploads, each of this one object, even where it stands for an
    /// empty folder. They may replace each other: the originals stay on disk.
    Uploads(usize),
}

/// A claimed name, free again once this is dropped.
pub(crate) struct Claim {
    claims: Claims,
    name: Name,
}

enum Name {
    Object(Arc<str>),
    Path(PathBuf),
}

/// Why a name can't be claimed.
#[derive(Debug)]
pub(crate) struct Conflict {
    /// The claimed name in the way.
    label: String,
    /// It is a folder the wanted name lies in, so that another name beside
    /// the wanted one is no way out.
    pub(crate) around: bool,
}

impl From<Conflict> for Error {
    fn from(conflict: Conflict) -> Self {
        Self::invalid(format!("“{}” is already being written by a running transfer", conflict.label))
    }
}

impl Claims {
    /// Claim `key`, with everything below it when it ends in `/`, for a job
    /// that must not share it.
    pub(crate) fn object(&self, connection_id: &str, bucket: &str, key: &str) -> Result<Claim, Conflict> {
        self.claim(format!("{connection_id}/{bucket}/{key}"), false)
    }

    /// Claim the one object `key` for an upload, which may share it with
    /// other uploads.
    pub(crate) fn upload(&self, connection_id: &str, bucket: &str, key: &str) -> Result<Claim, Conflict> {
        self.claim(format!("{connection_id}/{bucket}/{key}"), true)
    }

    /// Claim a local path, unless a job has it. Only the very path: a
    /// download that goes into another one's folder shares no name with it.
    pub(crate) fn path(&self, path: PathBuf) -> Option<Claim> {
        let new = self.0.lock().unwrap().paths.insert(path.clone());
        new.then(|| Claim { claims: self.clone(), name: Name::Path(path) })
    }

    fn claim(&self, name: String, upload: bool) -> Result<Claim, Conflict> {
        let mut held = self.0.lock().unwrap();
        if let Some(other) = held.in_the_way(&name, upload) {
            return Err(Conflict { label: key_label(other).to_owned(), around: other.len() < name.len() });
        }
        let name: Arc<str> = name.into();
        match held.objects.get_mut(&name) {
            Some(Writers::Uploads(count)) => *count += 1,
            _ => {
                held.objects.insert(name.clone(), if upload { Writers::Uploads(1) } else { Writers::One });
            }
        }
        Ok(Claim { claims: self.clone(), name: Name::Object(name) })
    }
}

impl Held {
    /// A claim that keeps `name` from being claimed: on a folder around it, on
    /// the name itself, or on something inside it. Takes a few lookups however
    /// much is claimed, as an upload asks this for every file.
    fn in_the_way(&self, name: &str, upload: bool) -> Option<&str> {
        let folders = name.match_indices('/').map(|(at, _)| &name[..=at]).filter(|folder| folder.len() < name.len());
        let around = folders
            .filter_map(|folder| self.objects.get_key_value(folder))
            .find(|(_, writers)| matches!(writers, Writers::One));
        let same = || {
            let found = self.objects.get_key_value(name);
            found.filter(|(_, writers)| !(upload && matches!(writers, Writers::Uploads(_))))
        };
        // What is inside a folder sorts right behind it.
        let inside = || {
            let next = self.objects.range::<str, _>((Bound::Excluded(name), Bound::Unbounded)).next();
            next.filter(|(other, _)| !upload && name.ends_with('/') && other.starts_with(name))
        };
        around.or_else(same).or_else(inside).map(|(other, _)| &**other)
    }
}

impl Drop for Claim {
    fn drop(&mut self) {
        let mut held = self.claims.0.lock().unwrap();
        match &self.name {
            Name::Path(path) => {
                held.paths.remove(path);
            }
            Name::Object(name) => match held.objects.get_mut(name) {
                Some(Writers::Uploads(count)) if *count > 1 => *count -= 1,
                _ => {
                    held.objects.remove(name);
                }
            },
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_claim_covers_its_name_and_a_folder_all_that_is_inside() {
        let claims = Claims::default();
        let free = |key: &str| claims.object("c", "b", key).is_ok();

        let file = claims.object("c", "b", "x/a.txt").unwrap();
        assert!(!free("x/a.txt"));
        assert!(!free("x/"), "a folder about to take in the claimed object");
        assert!(free("x/b.txt") && free("x/a.txt.bak") && free("x/a") && free("x/a.txt/"));
        // The same key elsewhere is another object.
        assert!(claims.object("c", "other", "x/a.txt").is_ok());
        assert!(claims.object("d", "b", "x/a.txt").is_ok());
        drop(file);

        let _folder = claims.object("c", "b", "x/").unwrap();
        assert!(!free("x/") && !free("x/a.txt") && !free("x/deep/a.txt") && !free("x/deep/"));
        assert!(free("x") && free("xy") && free("xy/"), "names that only start alike");
    }

    #[test]
    fn only_a_folder_around_a_name_rules_out_its_neighbours() {
        let claims = Claims::default();
        let _held = claims.object("c", "b", "x/new/").unwrap();
        let around = |key: &str| claims.object("c", "b", key).err().map(|conflict| conflict.around);
        assert_eq!(around("x/new/a.txt"), Some(true));
        assert_eq!(around("x/new/"), Some(false));
        assert_eq!(around("x/"), Some(false));
    }

    #[test]
    fn a_claim_is_released_when_dropped() {
        let claims = Claims::default();
        drop(claims.object("c", "b", "x/").unwrap());
        assert!(claims.object("c", "b", "x/a.txt").is_ok());

        let path = PathBuf::from("/downloads/a.txt");
        let first = claims.path(path.clone()).unwrap();
        assert!(claims.path(path.clone()).is_none());
        drop(first);
        assert!(claims.path(path).is_some());
    }

    #[test]
    fn uploads_share_names_with_uploads_only() {
        let claims = Claims::default();
        let first = claims.upload("c", "b", "photos/a.jpg").unwrap();
        let second = claims.upload("c", "b", "photos/a.jpg").unwrap();
        assert!(claims.object("c", "b", "photos/a.jpg").is_err());
        drop(first);
        assert!(claims.object("c", "b", "photos/a.jpg").is_err(), "the second upload still runs");
        assert!(claims.object("c", "b", "photos/").is_err(), "a folder that would take in the upload");
        assert!(claims.object("c", "b", "photos/b.jpg").is_ok(), "the folder itself is not claimed");
        drop(second);

        let moved = claims.object("c", "b", "photos/a.jpg").unwrap();
        assert!(claims.upload("c", "b", "photos/a.jpg").is_err(), "it would replace what a job moves there");
        assert!(claims.upload("c", "b", "photos/b.jpg").is_ok());
        drop(moved);
        let _moved = claims.object("c", "b", "photos/").unwrap();
        assert!(claims.upload("c", "b", "photos/b.jpg").is_err());
        assert!(claims.upload("c", "b", "photos/").is_err());
    }

    #[test]
    fn the_upload_of_an_empty_folder_claims_nothing_inside_it() {
        let claims = Claims::default();
        let file = claims.object("c", "b", "empty/a.txt").unwrap();
        let _folder = claims.upload("c", "b", "empty/").unwrap();
        drop(file);
        assert!(claims.object("c", "b", "empty/a.txt").is_ok());
        assert!(claims.object("c", "b", "empty/").is_err());
    }
}
