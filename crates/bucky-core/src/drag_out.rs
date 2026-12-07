//! Dragging objects out of the window to another application, which copies
//! them from the local paths it is given. Those paths are fixed the moment
//! the pointer leaves the window, so a drag is downloaded into a private
//! folder first and offered only once every file in it is complete.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;

use crate::error::{Error, Result};
use crate::format;
use crate::transfers::{JobId, RemoteItem};

/// A drag of only objects, this few and this small together, is downloaded as
/// soon as it starts: it can then be complete when the pointer reaches the
/// window's edge, and costs little when the drag stays inside to move them.
pub const PREFETCH_FILES: usize = 16;
pub const PREFETCH_BYTES: u64 = 32 * 1024 * 1024;
/// A drag is refused beyond these. What is dragged out lands on disk twice,
/// in the cache and where it is dropped; Download writes it once.
pub const MAX_FILES: u64 = 1_000;
pub const MAX_BYTES: u64 = 1024 * 1024 * 1024;

/// The objects among `items` and their bytes, leaving out what folders hold.
pub fn listed_size(items: &[RemoteItem]) -> (u64, u64) {
    items.iter().filter(|item| !item.is_folder()).fold((0, 0), |(files, bytes), item| (files + 1, bytes + item.size))
}

/// Whether a drag of `items` downloads as soon as it starts.
pub fn prefetch(items: &[RemoteItem]) -> bool {
    let (files, bytes) = listed_size(items);
    (1..=PREFETCH_FILES).contains(&items.len()) && files == items.len() as u64 && bytes <= PREFETCH_BYTES
}

/// Refuse a drag of more than can sensibly pass through the cache.
pub fn check_size(files: u64, bytes: u64) -> Result<()> {
    if files <= MAX_FILES && bytes <= MAX_BYTES {
        return Ok(());
    }
    Err(Error::invalid(format!(
        "Too much to drag out: more than {} or {}. Use Download instead.",
        format::plural(MAX_FILES, "file", "files"),
        format::size(MAX_BYTES)
    )))
}

/// What a drag-out download has to offer.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DragState {
    Downloading,
    /// Every file has arrived: where each dragged item is, and whether it is
    /// a folder.
    Ready(Vec<(PathBuf, bool)>),
    /// It failed, was cancelled or was discarded; nothing of it is left.
    Gone,
}

/// The folders drag-out jobs fill. One is offered only after its job ended
/// with every file in place, and is given up for deletion the moment its job
/// ends any other way, so a partial download is never mistaken for a file.
#[derive(Default)]
pub(crate) struct Folders(Mutex<HashMap<JobId, Folder>>);

struct Folder {
    dir: PathBuf,
    items: Vec<(PathBuf, bool)>,
    complete: bool,
}

impl Folders {
    /// Job `id` starts downloading into `dir`.
    pub(crate) fn begin(&self, id: JobId, dir: PathBuf) {
        self.0.lock().unwrap().insert(id, Folder { dir, items: Vec::new(), complete: false });
    }

    /// Where each dragged item of job `id` goes, and whether it is a folder.
    pub(crate) fn set_items(&self, id: JobId, items: Vec<(PathBuf, bool)>) {
        if let Some(folder) = self.0.lock().unwrap().get_mut(&id) {
            folder.items = items;
        }
    }

    /// Job `id` ended. Unless it ended `complete`, its folder is forgotten
    /// and returned to be deleted.
    pub(crate) fn end(&self, id: JobId, complete: bool) -> Option<PathBuf> {
        let mut folders = self.0.lock().unwrap();
        if complete {
            if let Some(folder) = folders.get_mut(&id) {
                folder.complete = true;
            }
            return None;
        }
        folders.remove(&id).map(|folder| folder.dir)
    }

    /// The dragged items of job `id`, once all of them are complete.
    pub(crate) fn ready(&self, id: JobId) -> Option<Vec<(PathBuf, bool)>> {
        let folders = self.0.lock().unwrap();
        folders.get(&id).filter(|folder| folder.complete && !folder.items.is_empty()).map(|folder| folder.items.clone())
    }

    /// Stop offering job `id`'s folder: forgotten and returned to be deleted
    /// when it is complete. A job still running keeps its folder until it
    /// ends, and gives it up then.
    pub(crate) fn discard(&self, id: JobId) -> Option<PathBuf> {
        let mut folders = self.0.lock().unwrap();
        if !folders.get(&id)?.complete {
            return None;
        }
        folders.remove(&id).map(|folder| folder.dir)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn file(key: &str, size: u64) -> RemoteItem {
        RemoteItem { key: key.into(), size }
    }

    #[test]
    fn only_small_selections_of_objects_download_when_the_drag_starts() {
        assert!(prefetch(&[file("a.txt", 10), file("b.txt", PREFETCH_BYTES - 10)]));
        assert!(!prefetch(&[]), "nothing to download");
        assert!(!prefetch(&[file("a.txt", 10), file("b.txt", PREFETCH_BYTES - 9)]), "sizes add up");
        assert!(!prefetch(&[file("a.txt", 10), file("photos/", 0)]), "a folder's size is unknown");
        let many: Vec<RemoteItem> = (0..=PREFETCH_FILES).map(|n| file(&format!("{n}.txt"), 1)).collect();
        assert!(prefetch(&many[..PREFETCH_FILES]));
        assert!(!prefetch(&many));
    }

    #[test]
    fn listed_size_counts_objects_but_not_folders() {
        assert_eq!(listed_size(&[file("a.txt", 10), file("photos/", 0), file("b.txt", 5)]), (2, 15));
    }

    #[test]
    fn drags_beyond_either_limit_are_refused() {
        assert!(check_size(MAX_FILES, MAX_BYTES).is_ok());
        assert!(check_size(MAX_FILES + 1, 0).is_err());
        assert!(check_size(1, MAX_BYTES + 1).is_err());
    }

    #[test]
    fn a_folder_is_offered_only_after_its_job_ended_complete() {
        let folders = Folders::default();
        let items = vec![(PathBuf::from("/cache/7/a.txt"), false), (PathBuf::from("/cache/7/photos"), true)];
        folders.begin(7, "/cache/7".into());
        folders.set_items(7, items.clone());
        assert_eq!(folders.ready(7), None, "files may still be partial");
        assert_eq!(folders.end(7, true), None, "a complete folder is kept");
        assert_eq!(folders.ready(7), Some(items));
        assert_eq!(folders.discard(7), Some(PathBuf::from("/cache/7")));
        assert_eq!(folders.ready(7), None);
        assert_eq!(folders.discard(7), None, "deleted once");
    }

    #[test]
    fn a_folder_whose_job_did_not_complete_is_deleted_and_never_offered() {
        let folders = Folders::default();
        folders.begin(3, "/cache/3".into());
        folders.set_items(3, vec![(PathBuf::from("/cache/3/a.txt"), false)]);
        assert_eq!(folders.discard(3), None, "a running job still writes into it");
        assert_eq!(folders.end(3, false), Some(PathBuf::from("/cache/3")));
        assert_eq!(folders.ready(3), None);
        assert_eq!(folders.end(4, false), None, "a job without a folder has nothing to delete");
    }
}
