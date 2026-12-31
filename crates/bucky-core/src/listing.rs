//! Rows of a folder listing, the sort and filter applied to them, and how far a listing has come.

use std::cmp::Ordering;
use std::collections::{HashMap, HashSet};
use std::rc::Rc;

use crate::error::Error;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum EntryKind {
    Folder,
    File,
}

/// One row: a common prefix ("folder") or an object, named relative to the
/// prefix that was listed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Entry {
    /// Relative to the listed prefix. Folders keep their trailing `/`; search
    /// results may contain further `/` separators.
    pub name: Box<str>,
    pub kind: EntryKind,
    pub size: u64,
    /// Seconds since the epoch; 0 when unknown (folders).
    pub modified: i64,
}

impl Entry {
    pub fn folder(name: impl Into<Box<str>>) -> Self {
        Self { name: name.into(), kind: EntryKind::Folder, size: 0, modified: 0 }
    }

    pub fn file(name: impl Into<Box<str>>, size: u64, modified: i64) -> Self {
        Self { name: name.into(), kind: EntryKind::File, size, modified }
    }

    pub fn is_folder(&self) -> bool {
        self.kind == EntryKind::Folder
    }

    /// The name without a folder's trailing slash.
    pub fn display_name(&self) -> &str {
        self.name.strip_suffix('/').unwrap_or(&self.name)
    }

    /// The last path segment, for search results that span folders.
    pub fn base_name(&self) -> &str {
        key_label(&self.name)
    }

    /// The full object key (or folder prefix) under `prefix`.
    pub fn key(&self, prefix: &str) -> String {
        let mut key = String::with_capacity(prefix.len() + self.name.len());
        key.push_str(prefix);
        key.push_str(&self.name);
        key
    }
}

/// How far the listing of a folder has come. `T` is the task that fetches it: it belongs to the
/// state, so that a listing that ends or is replaced ends its task too.
pub enum Progress<T> {
    /// Pages are arriving.
    Loading {
        /// The page being fetched; `None` for the first.
        from: Option<String>,
        /// Stop once this many rows are listed.
        want: usize,
        /// Names to select as they are listed again. `None` when the selection is to be left
        /// alone: going on with a listing, or once the user has changed it.
        restore: Option<HashSet<Box<str>>>,
        task: T,
    },
    /// Stopped before the end, at the page `next`, having listed enough rows for now.
    Partial { next: String },
    /// Every name is listed.
    Complete,
    /// The page `from` could not be fetched, on the way to `want` rows.
    Failed { error: Error, from: Option<String>, want: usize },
}

impl<T> Progress<T> {
    /// A page arrived, which makes `listed` rows so far; `next` names the one after it. Returns
    /// the page to fetch now, if the listing goes on.
    pub fn page(&mut self, listed: usize, next: Option<String>) -> Option<String> {
        let Self::Loading { from, want, .. } = self else { return None };
        match next {
            None => *self = Self::Complete,
            Some(next) if listed >= *want => *self = Self::Partial { next },
            Some(next) => {
                *from = Some(next.clone());
                return Some(next);
            }
        }
        None
    }

    pub fn fail(&mut self, error: Error) {
        if let Self::Loading { from, want, .. } = self {
            *self = Self::Failed { error, from: from.take(), want: *want };
        }
    }

    /// Sort out `names` that are about to be put in the folder, whose `rows` are listed so far:
    /// first those that are taken, then those only the provider can tell about. There are none of
    /// these once every name is listed.
    pub fn sort_names(&self, rows: &[Entry], names: Vec<String>) -> (Vec<String>, Vec<String>) {
        let listed: HashSet<&str> = rows.iter().map(Entry::display_name).collect();
        let (taken, mut unknown): (Vec<_>, Vec<_>) = names.into_iter().partition(|name| listed.contains(name.as_str()));
        if matches!(self, Self::Complete) {
            unknown.clear();
        }
        (taken, unknown)
    }

    /// Where a listing that stopped before its end goes on.
    pub fn rest(&self) -> Option<&str> {
        match self {
            Self::Partial { next } => Some(next),
            Self::Failed { from, .. } => from.as_deref(),
            Self::Loading { .. } | Self::Complete => None,
        }
    }

    /// How many rows to ask for next: `rows`, or more when more were asked for and haven't come.
    pub fn wanted(&self, rows: usize) -> usize {
        match self {
            Self::Loading { want, .. } | Self::Failed { want, .. } => rows.max(*want),
            Self::Partial { .. } | Self::Complete => rows,
        }
    }

    /// The names a reload is selecting again, which it stops doing.
    pub fn take_restore(&mut self) -> Option<HashSet<Box<str>>> {
        match self {
            Self::Loading { restore, .. } => restore.take(),
            _ => None,
        }
    }

    /// Have a reload select `names` instead of what it was to select again.
    pub fn restore_only(&mut self, names: HashSet<Box<str>>) {
        if let Self::Loading { restore: Some(restore), .. } = self {
            *restore = names;
        }
    }
}

/// How far a search through a folder and those below it has come; `T` as in [`Progress`].
pub enum SearchProgress<T> {
    Loading {
        /// Objects looked at so far.
        scanned: u64,
        /// See [`Progress::Loading`].
        restore: Option<HashSet<Box<str>>>,
        task: T,
    },
    /// Stopped at the most rows a search shows; more names match.
    Truncated,
    /// Everything was looked at.
    Complete,
    Failed(Error),
}

impl<T> SearchProgress<T> {
    /// A page of `listed` objects was looked at. `full` when more of them matched than fit;
    /// `next` names the page after it. Returns the page to fetch now, if the search goes on.
    pub fn page(&mut self, listed: u64, full: bool, next: Option<String>) -> Option<String> {
        let Self::Loading { scanned, .. } = self else { return None };
        if full {
            *self = Self::Truncated;
            return None;
        }
        *scanned += listed;
        if next.is_none() {
            *self = Self::Complete;
        }
        next
    }

    pub fn fail(&mut self, error: Error) {
        if let Self::Loading { .. } = self {
            *self = Self::Failed(error);
        }
    }

    /// See [`Progress::take_restore`].
    pub fn take_restore(&mut self) -> Option<HashSet<Box<str>>> {
        match self {
            Self::Loading { restore, .. } => restore.take(),
            _ => None,
        }
    }

    /// See [`Progress::restore_only`].
    pub fn restore_only(&mut self, names: HashSet<Box<str>>) {
        if let Self::Loading { restore: Some(restore), .. } = self {
            *restore = names;
        }
    }
}

/// The size of a folder with everything in it. `R` is a run that counts folders; dropping it
/// stops it.
pub enum FolderSize<R> {
    /// Shared by the folders the run still has to count, so that it ends with the last of them.
    Counting(Rc<R>),
    Done {
        objects: u64,
        bytes: u64,
    },
    Failed,
}

/// The sizes asked for in a listing, by folder name. They go with the listing, and the runs that
/// are still counting go with them.
pub struct FolderSizes<R>(HashMap<Box<str>, FolderSize<R>>);

impl<R> Default for FolderSizes<R> {
    fn default() -> Self {
        Self(HashMap::new())
    }
}

impl<R> FolderSizes<R> {
    pub fn get(&self, name: &str) -> Option<&FolderSize<R>> {
        self.0.get(name)
    }

    /// Count `names` with the run `begin` starts. Folders another run is counting are left to it,
    /// so that each has one run that will report it.
    pub fn count(&mut self, mut names: Vec<Box<str>>, begin: impl FnOnce(Vec<Box<str>>) -> R) {
        names.retain(|name| !matches!(self.get(name), Some(FolderSize::Counting(_))));
        if names.is_empty() {
            return;
        }
        let run = Rc::new(begin(names.clone()));
        self.0.extend(names.into_iter().map(|name| (name, FolderSize::Counting(run.clone()))));
    }

    /// A run counted `name`: its objects and bytes, or `None` when that failed.
    pub fn counted(&mut self, name: Box<str>, size: Option<(u64, u64)>) {
        let size = size.map_or(FolderSize::Failed, |(objects, bytes)| FolderSize::Done { objects, bytes });
        self.0.insert(name, size);
    }

    /// A run could not begin: forget the folders it was to count.
    pub fn give_up(&mut self, names: &[Box<str>]) {
        for name in names {
            self.0.remove(name);
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum SortKey {
    #[default]
    Name,
    Size,
    Modified,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Sort {
    pub key: SortKey,
    pub descending: bool,
}

/// How two entries order under `sort`. Folders always come before files,
/// whichever way the column is sorted; names break ties so the order is
/// stable across refreshes.
fn compare(a: &Entry, b: &Entry, sort: Sort) -> Ordering {
    a.kind.cmp(&b.kind).then_with(|| {
        let ordering = match sort.key {
            SortKey::Name => natural_cmp(&a.name, &b.name),
            SortKey::Size => a.size.cmp(&b.size).then_with(|| natural_cmp(&a.name, &b.name)),
            SortKey::Modified => a.modified.cmp(&b.modified).then_with(|| natural_cmp(&a.name, &b.name)),
        };
        if sort.descending { ordering.reverse() } else { ordering }
    })
}

/// Order `indices` (into `entries`) by `sort`.
pub fn sort_indices(entries: &[Entry], indices: &mut [u32], sort: Sort) {
    indices.sort_unstable_by(|&a, &b| compare(&entries[a as usize], &entries[b as usize], sort));
}

/// Merge `added` (indices into `entries`, in any order) into `view`, which is
/// already sorted by `sort`. Linear in the combined length, so a listing that
/// arrives page by page stays sorted without re-sorting everything.
pub fn merge_sorted(entries: &[Entry], view: &mut Vec<u32>, mut added: Vec<u32>, sort: Sort) {
    if added.is_empty() {
        return;
    }
    sort_indices(entries, &mut added, sort);
    if view.is_empty() {
        *view = added;
        return;
    }
    let precedes = |a: u32, b: u32| compare(&entries[a as usize], &entries[b as usize], sort).is_le();
    let old = std::mem::take(view);
    view.reserve(old.len() + added.len());
    let (mut i, mut j) = (0, 0);
    while i < old.len() && j < added.len() {
        if precedes(old[i], added[j]) {
            view.push(old[i]);
            i += 1;
        } else {
            view.push(added[j]);
            j += 1;
        }
    }
    view.extend_from_slice(&old[i..]);
    view.extend_from_slice(&added[j..]);
}

/// Indices of entries `needle` matches.
pub fn filter_indices(entries: &[Entry], needle: &Needle) -> Vec<u32> {
    entries.iter().enumerate().filter(|(_, entry)| needle.matches_entry(entry)).map(|(ix, _)| ix as u32).collect()
}

/// A case-insensitive substring query, lowered once.
pub struct Needle {
    lower: String,
    ascii: bool,
}

impl Needle {
    pub fn new(query: &str) -> Self {
        let lower = query.trim().to_lowercase();
        let ascii = lower.is_ascii();
        Self { lower, ascii }
    }

    pub fn is_empty(&self) -> bool {
        self.lower.is_empty()
    }

    /// Whether the entry's own name (its last segment, without a folder's
    /// slash) contains the query.
    pub fn matches_entry(&self, entry: &Entry) -> bool {
        self.matches(entry.base_name())
    }

    fn matches(&self, haystack: &str) -> bool {
        if self.lower.is_empty() {
            return true;
        }
        if self.ascii && haystack.is_ascii() {
            let needle = self.lower.as_bytes();
            return haystack.as_bytes().windows(needle.len()).any(|window| window.eq_ignore_ascii_case(needle));
        }
        haystack.to_lowercase().contains(&self.lower)
    }
}

/// Case-insensitive "natural" order: `file2` before `file10`.
fn natural_cmp(a: &str, b: &str) -> Ordering {
    let (mut a, mut b) = (a.as_bytes(), b.as_bytes());
    loop {
        match (a.first(), b.first()) {
            (None, None) => return Ordering::Equal,
            (None, Some(_)) => return Ordering::Less,
            (Some(_), None) => return Ordering::Greater,
            (Some(x), Some(y)) if x.is_ascii_digit() && y.is_ascii_digit() => {
                let a_len = a.iter().take_while(|c| c.is_ascii_digit()).count();
                let b_len = b.iter().take_while(|c| c.is_ascii_digit()).count();
                let (a_num, b_num) = (&a[..a_len], &b[..b_len]);
                let a_trim = trim_zeros(a_num);
                let b_trim = trim_zeros(b_num);
                let ordering = a_trim.len().cmp(&b_trim.len()).then_with(|| a_trim.cmp(b_trim));
                if ordering != Ordering::Equal {
                    return ordering;
                }
                a = &a[a_len..];
                b = &b[b_len..];
            }
            (Some(&x), Some(&y)) => {
                let ordering = x.to_ascii_lowercase().cmp(&y.to_ascii_lowercase());
                if ordering != Ordering::Equal {
                    return ordering;
                }
                a = &a[1..];
                b = &b[1..];
            }
        }
    }
}

fn trim_zeros(digits: &[u8]) -> &[u8] {
    let zeros = digits.iter().take_while(|&&c| c == b'0').count();
    &digits[zeros.min(digits.len().saturating_sub(1))..]
}

/// The last segment of a key, without a folder's trailing slash: `a/b.txt` →
/// `b.txt`, `a/c/` → `c`.
pub fn key_label(key: &str) -> &str {
    let trimmed = key.strip_suffix('/').unwrap_or(key);
    trimmed.rsplit_once('/').map_or(trimmed, |(_, last)| last)
}

/// Whether `key` is a folder placeholder: the zero-byte `folder/` object
/// tools create so that an empty folder shows.
pub fn is_placeholder(key: &str, size: u64) -> bool {
    key.ends_with('/') && size == 0
}

/// The prefix one level up: `a/b/` → `a/`, `a/` → ``.
pub fn parent_prefix(prefix: &str) -> &str {
    let trimmed = prefix.strip_suffix('/').unwrap_or(prefix);
    match trimmed.rfind('/') {
        Some(ix) => &prefix[..=ix],
        None => "",
    }
}

/// A file name and its extension, dot included: `a.tar.gz` → `a.tar` and
/// `.gz`. A leading dot starts a name, not an extension: `.env` has none.
pub(crate) fn split_extension(name: &str) -> (&str, &str) {
    match name.rfind('.') {
        Some(dot) if dot > 0 => name.split_at(dot),
        _ => (name, ""),
    }
}

/// A name for a copy of `name` kept beside it, the first that isn't in
/// `taken`: `report.pdf` → `report (copy).pdf`, then `report (copy 2).pdf`.
/// A folder's name has no extension: `v1.2` → `v1.2 (copy)`.
pub fn copy_name(name: &str, folder: bool, taken: &HashSet<String>) -> String {
    let (stem, extension) = if folder { (name, "") } else { split_extension(name) };
    let mut number = 1u32;
    loop {
        let candidate = match number {
            1 => format!("{stem} (copy){extension}"),
            _ => format!("{stem} (copy {number}){extension}"),
        };
        if !taken.contains(&candidate) {
            return candidate;
        }
        number += 1;
    }
}

/// `(label, prefix)` for each folder from the bucket root down to `prefix`.
pub fn breadcrumbs(prefix: &str) -> Vec<(&str, &str)> {
    let mut crumbs = Vec::new();
    let mut end = 0;
    for segment in prefix.split_inclusive('/') {
        end += segment.len();
        let label = segment.strip_suffix('/').unwrap_or(segment);
        crumbs.push((label, &prefix[..end]));
    }
    crumbs
}

/// Why `name` cannot be used for a new object or folder, if it cannot. A
/// `/` puts it in a subfolder.
pub fn validate_name(name: &str) -> Result<(), &'static str> {
    if name.trim().is_empty() {
        return Err("Enter a name");
    }
    if name.starts_with('/') || name.contains("//") {
        return Err("Folder names can't be empty");
    }
    if name.split('/').any(|part| part == "." || part == "..") {
        return Err("“.” and “..” can't be used as names");
    }
    if name.len() > 1024 {
        return Err("Names are limited to 1024 bytes");
    }
    if name.chars().any(char::is_control) {
        return Err("Names can't contain control characters");
    }
    Ok(())
}

/// The rules every S3 provider shares for bucket names: 3–63 lowercase
/// letters, digits, hyphens and dots, starting and ending with a letter or
/// digit, and not shaped like an IP address.
pub fn validate_bucket_name(name: &str) -> Result<(), &'static str> {
    if name.is_empty() {
        return Err("Enter a name");
    }
    if !(3..=63).contains(&name.len()) {
        return Err("Bucket names are 3 to 63 characters long");
    }
    if !name.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-' || b == b'.') {
        return Err("Use lowercase letters, digits, “-” and “.” only");
    }
    let edge = |b: u8| b.is_ascii_lowercase() || b.is_ascii_digit();
    if !edge(name.as_bytes()[0]) || !edge(name.as_bytes()[name.len() - 1]) {
        return Err("Start and end with a letter or digit");
    }
    if name.contains("..") || name.contains(".-") || name.contains("-.") {
        return Err("Dots can't be next to another dot or a hyphen");
    }
    if name.split('.').count() == 4 && name.split('.').all(|part| part.parse::<u8>().is_ok()) {
        return Err("Bucket names can't look like an IP address");
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bucket_names() {
        for good in ["abc", "my-bucket.2026", "a1b", &"a".repeat(63)] {
            assert_eq!(validate_bucket_name(good), Ok(()), "{good}");
        }
        for bad in
            ["", "ab", "My-Bucket", "under_score", "-start", "end-", "a..b", "a.-b", "192.168.0.1", &"a".repeat(64)]
        {
            assert!(validate_bucket_name(bad).is_err(), "{bad}");
        }
    }

    fn names(entries: &[Entry], indices: &[u32]) -> Vec<String> {
        indices.iter().map(|&ix| entries[ix as usize].name.to_string()).collect()
    }

    fn sample() -> Vec<Entry> {
        vec![
            Entry::file("file10.txt", 5, 300),
            Entry::folder("Zeta/"),
            Entry::file("file2.txt", 50, 100),
            Entry::folder("alpha/"),
            Entry::file("File1.txt", 500, 200),
        ]
    }

    #[test]
    fn folders_lead_and_names_sort_naturally() {
        let entries = sample();
        let mut ix: Vec<u32> = (0..entries.len() as u32).collect();
        sort_indices(&entries, &mut ix, Sort::default());
        assert_eq!(names(&entries, &ix), ["alpha/", "Zeta/", "File1.txt", "file2.txt", "file10.txt"]);

        sort_indices(&entries, &mut ix, Sort { key: SortKey::Name, descending: true });
        assert_eq!(names(&entries, &ix), ["Zeta/", "alpha/", "file10.txt", "file2.txt", "File1.txt"]);
    }

    #[test]
    fn sorts_by_size_and_date_with_folders_first() {
        let entries = sample();
        let mut ix: Vec<u32> = (0..entries.len() as u32).collect();
        sort_indices(&entries, &mut ix, Sort { key: SortKey::Size, descending: true });
        assert_eq!(names(&entries, &ix), ["Zeta/", "alpha/", "File1.txt", "file2.txt", "file10.txt"]);
        sort_indices(&entries, &mut ix, Sort { key: SortKey::Modified, descending: false });
        assert_eq!(&names(&entries, &ix)[2..], ["file2.txt", "File1.txt", "file10.txt"]);
    }

    #[test]
    fn merging_pages_matches_a_full_sort() {
        let names = ["b10", "a/", "B2", "c", "a1", "z/", "b1", "m/", "a10", "A2"];
        let entries: Vec<Entry> = names
            .iter()
            .enumerate()
            .map(
                |(i, n)| {
                    if n.ends_with('/') { Entry::folder(*n) } else { Entry::file(*n, (i * 7 % 5) as u64, i as i64) }
                },
            )
            .collect();
        for sort in [
            Sort::default(),
            Sort { key: SortKey::Size, descending: true },
            Sort { key: SortKey::Modified, descending: false },
        ] {
            let mut expected: Vec<u32> = (0..entries.len() as u32).collect();
            sort_indices(&entries, &mut expected, sort);
            let mut view = Vec::new();
            for page in [0..3u32, 3..4, 4..10] {
                merge_sorted(&entries, &mut view, page.rev().collect(), sort);
            }
            assert_eq!(view, expected, "{sort:?}");
        }
    }

    #[test]
    fn natural_order_handles_zeros_and_case() {
        assert_eq!(natural_cmp("a01", "a1"), Ordering::Equal);
        assert_eq!(natural_cmp("a9", "a10"), Ordering::Less);
        assert_eq!(natural_cmp("B", "a"), Ordering::Greater);
        assert_eq!(natural_cmp("img", "img2"), Ordering::Less);
        assert_eq!(natural_cmp("0", "00"), Ordering::Equal);
    }

    #[test]
    fn filters_case_insensitively_including_unicode() {
        let entries =
            vec![Entry::file("Report-2024.PDF", 1, 1), Entry::file("photo.jpg", 1, 1), Entry::file("Ärger.txt", 1, 1)];
        let find = |query: &str| filter_indices(&entries, &Needle::new(query));
        assert_eq!(find("pdf"), [0]);
        assert_eq!(find("  "), [0, 1, 2]);
        assert_eq!(find("ärg"), [2]);
        assert_eq!(find("missing"), Vec::<u32>::new());
    }

    #[test]
    fn prefixes() {
        assert_eq!(parent_prefix("a/b/"), "a/");
        assert_eq!(parent_prefix("a/"), "");
        assert_eq!(parent_prefix(""), "");
        assert_eq!(key_label("a/b/c.txt"), "c.txt");
        assert_eq!(key_label("a/b/"), "b");
        assert_eq!(key_label("top"), "top");
        assert_eq!(breadcrumbs("a/b/"), [("a", "a/"), ("b", "a/b/")]);
        assert!(breadcrumbs("").is_empty());
        let e = Entry::file("x/y.txt", 0, 0);
        assert_eq!(e.base_name(), "y.txt");
        assert_eq!(e.key("root/"), "root/x/y.txt");
        assert_eq!(Entry::folder("dir/").display_name(), "dir");
    }

    #[test]
    fn validates_names() {
        assert!(validate_name("ok.txt").is_ok());
        assert!(validate_name("a/b.txt").is_ok());
        assert!(validate_name(" ").is_err());
        assert!(validate_name("a//b").is_err());
        assert!(validate_name("../x").is_err());
        assert!(validate_name("bad\nname").is_err());
    }

    #[test]
    fn copy_names_go_before_the_extension_and_skip_taken_ones() {
        let mut taken = HashSet::new();
        for expected in ["report (copy).pdf", "report (copy 2).pdf", "report (copy 3).pdf"] {
            let name = copy_name("report.pdf", false, &taken);
            assert_eq!(name, expected);
            taken.insert(name);
        }
        // A gap left by a deleted copy is filled again.
        taken.remove("report (copy 2).pdf");
        assert_eq!(copy_name("report.pdf", false, &taken), "report (copy 2).pdf");
        // Other names in the folder don't matter, the original's included.
        let taken = HashSet::from(["notes".to_owned(), "notes (copy).txt".to_owned()]);
        assert_eq!(copy_name("notes", false, &taken), "notes (copy)");

        let none = HashSet::new();
        assert_eq!(copy_name("a.tar.gz", false, &none), "a.tar (copy).gz");
        assert_eq!(copy_name(".env", false, &none), ".env (copy)");
        assert_eq!(copy_name(".config.json", false, &none), ".config (copy).json");
        assert_eq!(copy_name("über.txt", false, &none), "über (copy).txt");
        assert_eq!(copy_name("v1.2", true, &none), "v1.2 (copy)");
        assert_eq!(copy_name("photos", true, &HashSet::from(["photos (copy)".to_owned()])), "photos (copy 2)");
    }

    fn loading(want: usize) -> Progress<()> {
        Progress::Loading { from: None, want, restore: None, task: () }
    }

    fn searching() -> SearchProgress<()> {
        SearchProgress::Loading { scanned: 0, restore: Some(HashSet::from(["b.txt".into()])), task: () }
    }

    fn token(name: &str) -> Option<String> {
        Some(name.to_owned())
    }

    #[test]
    fn a_folder_is_listed_page_by_page_until_enough_rows_are_there() {
        let mut progress = loading(2000);
        assert_eq!(progress.page(1000, token("p2")), token("p2"));
        assert_eq!(progress.page(2000, token("p3")), None);
        assert_eq!(progress.rest(), Some("p3"));

        let mut progress = loading(2001);
        assert_eq!(progress.page(1500, None), None);
        assert!(matches!(progress, Progress::Complete));
        assert_eq!(progress.rest(), None);
    }

    #[test]
    fn a_failed_page_can_be_tried_again() {
        let mut progress = loading(2500);
        progress.page(1000, token("p2"));
        progress.fail(Error::invalid("no"));
        assert_eq!(progress.rest(), Some("p2"));
        // As far as was asked for when it failed, not just one page more.
        assert_eq!(progress.wanted(1001), 2500);

        // Nothing is listed yet, so there is nothing to go on from.
        let mut progress = loading(1);
        progress.fail(Error::invalid("no"));
        assert!(matches!(progress, Progress::Failed { .. }));
        assert_eq!(progress.rest(), None);
    }

    #[test]
    fn only_a_complete_listing_tells_that_a_name_is_free() {
        let rows = [Entry::file("a.txt", 1, 1), Entry::folder("docs/")];
        let sort = |progress: &Progress<()>| {
            let names = ["new.txt", "a.txt", "docs"].map(str::to_owned).to_vec();
            let (taken, unknown) = progress.sort_names(&rows, names);
            assert_eq!(taken, ["a.txt", "docs"]);
            unknown
        };
        let mut progress = loading(1);
        assert_eq!(sort(&progress), ["new.txt"], "loading");
        progress.page(2, token("p2"));
        assert_eq!(sort(&progress), ["new.txt"], "partly listed");
        let mut progress = loading(5);
        progress.page(2, token("p2"));
        progress.fail(Error::invalid("no"));
        assert_eq!(sort(&progress), ["new.txt"], "failed");
        let mut progress = loading(1);
        progress.page(2, None);
        assert!(sort(&progress).is_empty(), "complete");
    }

    #[test]
    fn a_second_reload_takes_over_what_the_first_was_asked_for() {
        let names = Some(HashSet::from(["b.txt".into()]));
        let mut progress = Progress::Loading { from: None, want: 2500, restore: names.clone(), task: () };
        assert_eq!(progress.wanted(0), 2500);
        assert_eq!(progress.take_restore(), names);
        // Taken once: what the user selects meanwhile isn't added to.
        assert_eq!(progress.take_restore(), None);
        // Once everything is listed, a reload asks for the rows there are.
        progress.page(1200, None);
        assert_eq!(progress.wanted(1200), 1200);

        let mut search = searching();
        assert_eq!(search.take_restore(), names);
        assert_eq!(search.take_restore(), None);
    }

    #[test]
    fn a_search_counts_objects_and_says_how_it_ended() {
        let mut search = searching();
        assert_eq!(search.page(1000, false, token("p2")), token("p2"));
        assert_eq!(search.page(400, false, token("p3")), token("p3"));
        assert!(matches!(search, SearchProgress::Loading { scanned: 1400, .. }));
        assert_eq!(search.page(10, false, None), None);
        assert!(matches!(search, SearchProgress::Complete));

        // Matches were left out, whether or not that was the last page.
        for next in [token("p2"), None] {
            let mut search = searching();
            assert_eq!(search.page(1000, true, next), None);
            assert!(matches!(search, SearchProgress::Truncated));
        }

        let mut search = searching();
        search.fail(Error::invalid("no"));
        assert!(matches!(search, SearchProgress::Failed(_)));
    }

    fn sized(sizes: &FolderSizes<Rc<()>>, name: &str) -> &'static str {
        match sizes.get(name) {
            None => "none",
            Some(FolderSize::Counting(_)) => "counting",
            Some(FolderSize::Done { .. }) => "done",
            Some(FolderSize::Failed) => "failed",
        }
    }

    #[test]
    fn a_second_size_run_leaves_folders_being_counted_to_the_first() {
        let mut sizes = FolderSizes::default();
        let (first, second) = (Rc::new(()), Rc::new(()));
        sizes.count(vec!["a/".into(), "b/".into()], |_| first.clone());
        sizes.counted("a/".into(), Some((1, 10)));
        sizes.count(vec!["a/".into(), "b/".into(), "c/".into()], |names| {
            // `a/` is done and can be counted again; `b/` still has a run to report it.
            assert_eq!(names.join(" "), "a/ c/");
            second.clone()
        });
        assert_eq!(["a/", "b/", "c/"].map(|name| sized(&sizes, name)), ["counting"; 3]);
        assert_eq!(Rc::strong_count(&first), 2, "the first run was stopped, so b/ would count forever");

        // The second can't begin, which is nothing to the first.
        sizes.give_up(&["a/".into(), "c/".into()]);
        assert_eq!(["a/", "b/", "c/"].map(|name| sized(&sizes, name)), ["none", "counting", "none"]);
        sizes.counted("b/".into(), None);
        assert_eq!(sized(&sizes, "b/"), "failed");
        assert_eq!((Rc::strong_count(&first), Rc::strong_count(&second)), (1, 1), "a run outlived its folders");
    }

    #[test]
    fn size_runs_stop_with_the_listing_they_count() {
        let mut sizes = FolderSizes::default();
        let run = Rc::new(());
        sizes.count(vec!["a/".into(), "b/".into()], |_| run.clone());
        sizes.counted("a/".into(), Some((1, 10)));
        assert_eq!(Rc::strong_count(&run), 2);
        sizes = FolderSizes::default();
        assert_eq!(Rc::strong_count(&run), 1);
        assert_eq!(sized(&sizes, "b/"), "none");
    }

    #[test]
    fn a_name_that_arrives_is_selected_instead_of_what_was_selected_before() {
        let (old, new) = (HashSet::from(["old".into(), "x".into()]), HashSet::from(["new".into()]));
        let mut progress = Progress::Loading { from: None, want: 1, restore: Some(old), task: () };
        progress.restore_only(new.clone());
        assert_eq!(progress.take_restore(), Some(new.clone()));
        // The selection is the user's by now, or never was the listing's to restore.
        progress.restore_only(new.clone());
        assert_eq!(progress.take_restore(), None);

        let mut search = searching();
        search.restore_only(new.clone());
        assert_eq!(search.take_restore(), Some(new));
    }
}
