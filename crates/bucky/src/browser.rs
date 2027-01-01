//! One tab: a folder of a bucket, its listing, selection and commands.

use std::cell::OnceCell;
use std::collections::HashSet;
use std::convert::Infallible;
use std::ops::Range;
use std::path::PathBuf;
use std::pin::pin;
use std::sync::Arc;

use bucky_core::error::{Error, ErrorKind};
use bucky_core::format;
use bucky_core::listing::{self, Entry, FolderSize, FolderSizes, Needle, Progress, SearchProgress, Sort, SortKey};
use bucky_core::selection::{Click, Selection};
use bucky_core::session::{Page, Session};
use bucky_core::transfers::{CopySource, JobId, JobScope, JobStatus, RemoteItem, Transfers};
use futures::channel::oneshot;
use futures::future::{self, Either};
use futures::{FutureExt, StreamExt};
use gpui_kit::assets::IconName;
use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::component::input::{Input, InputEvent, InputState};
use gpui_kit::component::menu::{ContextMenuExt, DropdownMenu, PopupMenu};
use gpui_kit::component::scroll::ScrollableElement;
use gpui_kit::component::spinner::Spinner;
use gpui_kit::component::{ActiveTheme, Disableable, Icon, Sizable, StyledExt, WindowExt, h_flex, v_flex};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, AppContext, ClickEvent, ClipboardItem, Context, Entity, EventEmitter, ExternalPaths, FocusHandle, Focusable,
    InteractiveElement, IntoElement, MouseButton, MouseDownEvent, ParentElement, PathPromptOptions, Render,
    ScrollStrategy, SharedString, StatefulInteractiveElement, Styled, Subscription, Task, UniformListScrollHandle,
    WeakEntity, Window, div, uniform_list,
};
use serde::{Deserialize, Serialize};

use crate::actions::*;
use crate::app_state::{self, AppState, Copied};
use crate::transfers_ui::{TransfersEvent, TransfersModel, start_job};
use crate::{dialogs, drag_out, properties};

/// Rows being dragged to another folder, or out of the window.
pub struct DraggedRows {
    tab: WeakEntity<BrowserTab>,
    /// The row the drag starts on.
    entry: u32,
    /// Set when the drag starts. Until the rows are dropped the tab can list its folder again,
    /// which gives other rows these positions.
    dragged: OnceCell<Dragged>,
}

struct Dragged {
    from: Location,
    items: Vec<RemoteItem>,
}

impl DraggedRows {
    fn new(tab: WeakEntity<BrowserTab>, entry: u32) -> Self {
        Self { tab, entry, dragged: OnceCell::new() }
    }

    fn start(&self, cx: &App) -> Option<&Dragged> {
        let tab = self.tab.upgrade()?;
        let tab = tab.read(cx);
        let start = || Dragged { from: tab.location.clone(), items: tab.dragged_items(self.entry) };
        Some(self.dragged.get_or_init(start))
    }
}

/// What follows the pointer while rows are dragged.
struct DragPreview {
    label: SharedString,
    folder: bool,
}

impl Render for DragPreview {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = cx.theme();
        h_flex()
            .px_2()
            .py_1()
            .gap_1p5()
            .rounded(theme.radius)
            .bg(theme.popover)
            .border_1()
            .border_color(theme.border)
            .shadow_md()
            .text_sm()
            .text_color(theme.popover_foreground)
            .child(
                Icon::new(if self.folder { IconName::Folder } else { IconName::File })
                    .small()
                    .text_color(theme.muted_foreground),
            )
            .child(self.label.clone())
    }
}

/// What the preview of a drag shows for `items`: one's name and whether it is a folder, or
/// their number.
fn drag_label(items: &[RemoteItem]) -> (SharedString, bool) {
    match items {
        [one] => (listing::key_label(&one.key).to_owned().into(), one.is_folder()),
        many => (format!("{} items", format::count(many.len() as u64)).into(), false),
    }
}

/// Rows moved by Page Up / Page Down.
const PAGE_ROWS: isize = 20;
/// Search results stop growing here; refine the query to see more.
const SEARCH_LIMIT: usize = 20_000;
/// The next page of a folder is fetched once the list is scrolled this close to its end.
const LOAD_AHEAD: usize = 50;

#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Location {
    pub connection_id: String,
    pub bucket: String,
    /// Empty at the bucket root, else ends in `/`.
    pub prefix: String,
}

impl Location {
    pub fn root(connection_id: impl Into<String>, bucket: impl Into<String>) -> Self {
        Self { connection_id: connection_id.into(), bucket: bucket.into(), prefix: String::new() }
    }

    pub fn title(&self) -> &str {
        if self.prefix.is_empty() { &self.bucket } else { listing::key_label(&self.prefix) }
    }

    pub fn s3_uri(&self) -> String {
        format!("s3://{}/{}", self.bucket, self.prefix)
    }

    /// The bucket and the folders below it: `photos/2026`.
    fn path(&self) -> String {
        format!("{}/{}", self.bucket, self.prefix).trim_end_matches('/').to_owned()
    }

    /// The same bucket, at `prefix`.
    fn at(&self, prefix: String) -> Self {
        Self { prefix, ..self.clone() }
    }

    fn same_bucket(&self, other: &Self) -> bool {
        self.connection_id == other.connection_id && self.bucket == other.bucket
    }

    /// Start a transfer in this bucket. A command that takes several steps, with a dialog or a
    /// request in between, keeps the location it was given: the tab may show another by then.
    fn run_job(
        &self,
        start: impl FnOnce(&Arc<Transfers>, Arc<Session>, String) -> JobId + 'static,
        window: &mut Window,
        cx: &mut App,
    ) {
        let bucket = self.bucket.clone();
        start_job(&self.connection_id, move |t, session| start(t, session, bucket), window, cx);
    }
}

/// Rows from the provider, and the sorted, filtered order they are shown in.
#[derive(Default)]
struct Rows {
    entries: Vec<Entry>,
    view: Vec<u32>,
}

impl Rows {
    /// Add a page. Entries `filter` matches are shown, and those named in `restore` selected.
    fn add(
        &mut self,
        page: impl IntoIterator<Item = Entry>,
        sort: Sort,
        filter: Option<&Needle>,
        restore: Option<&HashSet<Box<str>>>,
        selection: &mut Selection,
    ) {
        let mut added = Vec::new();
        for entry in page {
            let ix = self.entries.len() as u32;
            if restore.is_some_and(|names| names.contains(&entry.name)) {
                selection.restore(ix);
            }
            if filter.is_none_or(|needle| needle.matches_entry(&entry)) {
                added.push(ix);
            }
            self.entries.push(entry);
        }
        listing::merge_sorted(&self.entries, &mut self.view, added, sort);
    }
}

struct Folder {
    rows: Rows,
    progress: Progress<Task<()>>,
}

struct Search {
    query: String,
    rows: Rows,
    progress: SearchProgress<Task<()>>,
}

/// Names about to be put in a folder that it already has.
struct Clashes {
    taken: Vec<String>,
    /// Why the provider couldn't be asked about the names that aren't listed.
    unchecked: Option<Error>,
}

/// A name about to be added to the rows on show at `location`. It is selected once it is listed
/// there, unless adding it fails or the user has selected something else by then.
#[derive(PartialEq)]
struct Expected {
    location: Location,
    name: Box<str>,
    source: Source,
}

/// What adds an [`Expected`] name.
#[derive(PartialEq)]
enum Source {
    NewFolder,
    /// `job` gives the name to `row`.
    Rename {
        row: Box<str>,
        job: JobId,
    },
}

pub enum TabEvent {
    /// The tab shows another folder.
    Changed,
    OpenInNewTab(Location),
}

pub struct BrowserTab {
    location: Location,
    back: Vec<Location>,
    forward: Vec<Location>,
    folder: Folder,
    search: Option<Search>,
    sort: Sort,
    filter: Entity<InputState>,
    needle: Needle,
    /// Rows on show (indices into their `entries`).
    selection: Selection,
    /// Of the folders listed. A search finds only files.
    folder_sizes: FolderSizes<Task<()>>,
    scroll: UniformListScrollHandle,
    focus: FocusHandle,
    expected: Option<Expected>,
    _subscriptions: Vec<Subscription>,
}

impl EventEmitter<TabEvent> for BrowserTab {}

impl Focusable for BrowserTab {
    fn focus_handle(&self, _: &App) -> FocusHandle {
        self.focus.clone()
    }
}

impl BrowserTab {
    pub fn new(location: Location, window: &mut Window, cx: &mut Context<Self>) -> Self {
        let filter = cx.new(|cx| InputState::new(window, cx).placeholder("Filter this folder"));
        let subscription =
            cx.subscribe_in(&filter, window, |this, state, event: &InputEvent, window, cx| match event {
                InputEvent::Change => {
                    let text = state.read(cx).value().to_string();
                    this.set_filter(&text, cx);
                }
                InputEvent::PressEnter { .. } => this.search_subfolders(&SearchSubfolders, window, cx),
                _ => {}
            });
        let transfers = cx.subscribe(&TransfersModel::global(cx), |this, _, TransfersEvent::Finished(ended), _| {
            if matches!(ended.status, JobStatus::Failed(_) | JobStatus::Cancelled) {
                let by = |source: &Source| matches!(source, Source::Rename { job, .. } if *job == ended.id);
                this.expected.take_if(|expected| by(&expected.source));
            }
        });
        Self {
            folder: Self::list_folder(&location, 1, None, cx),
            location,
            back: Vec::new(),
            forward: Vec::new(),
            search: None,
            sort: Sort::default(),
            filter,
            needle: Needle::new(""),
            selection: Selection::default(),
            folder_sizes: FolderSizes::default(),
            scroll: UniformListScrollHandle::new(),
            focus: cx.focus_handle().tab_stop(true),
            expected: None,
            _subscriptions: vec![subscription, transfers],
        }
    }

    pub fn location(&self) -> &Location {
        &self.location
    }

    /// Whether this tab lists a folder the job changed.
    pub fn shows_changes_in(&self, scope: &JobScope) -> bool {
        let here = &self.location;
        scope.touches(&here.connection_id, &here.bucket, &here.prefix, self.search.is_some())
    }

    // ----- Loading ---------------------------------------------------------------------------

    /// List the current folder again, as far as it was listed before, and
    /// repeat the search when one is shown, keeping the selection by name.
    pub fn reload(&mut self, cx: &mut Context<Self>) {
        // A reload that isn't through is taken over: what it has listed and selected so far says
        // little about the rows before it.
        let restore = self.take_restore().unwrap_or_else(|| {
            let entries = &self.rows().entries;
            self.selection.rows().filter_map(|ix| entries.get(ix as usize)).map(|e| e.name.clone()).collect()
        });
        let want = self.folder.progress.wanted(self.folder.rows.entries.len().max(1));
        match self.search.as_ref().map(|s| s.query.clone()) {
            Some(query) => {
                self.relist(want, None, cx);
                self.search = Some(Self::list_search(&self.location, query, restore, cx));
            }
            None => self.relist(want, Some(restore), cx),
        }
    }

    /// Replace the folder's rows by a new listing of at least `want` rows, selecting the names in
    /// `restore`.
    fn relist(&mut self, want: usize, restore: Option<HashSet<Box<str>>>, cx: &mut Context<Self>) {
        self.selection.clear();
        self.folder_sizes = FolderSizes::default();
        self.folder = Self::list_folder(&self.location, want, restore, cx);
        cx.notify();
    }

    fn list_folder(
        location: &Location,
        want: usize,
        restore: Option<HashSet<Box<str>>>,
        cx: &mut Context<Self>,
    ) -> Folder {
        let task = Self::fetch(location, None, None, cx);
        Folder { rows: Rows::default(), progress: Progress::Loading { from: None, want, restore, task } }
    }

    /// Fetch pages of `location`, starting at the page `from` names, for as long as
    /// [`Self::folder_page`] asks for another. With `needle` it is a search of every folder below
    /// too, whose matches go to [`Self::search_page`].
    fn fetch(
        location: &Location,
        needle: Option<Needle>,
        mut from: Option<String>,
        cx: &mut Context<Self>,
    ) -> Task<()> {
        let session = app_state::session(&location.connection_id, cx);
        let (bucket, prefix) = (location.bucket.clone(), location.prefix.clone());
        let needle = needle.map(Arc::new);
        let searching = needle.is_some();
        cx.spawn(async move |this, cx| {
            let ended: Result<(), Error> = async {
                let session = session.await?;
                loop {
                    let (session, bucket, prefix, needle, token) =
                        (session.clone(), bucket.clone(), prefix.clone(), needle.clone(), from.take());
                    let (page, listed) = bucky_core::spawn(async move {
                        let mut page = session.list_page(&bucket, &prefix, searching, token).await?;
                        let listed = page.entries.len() as u64;
                        if let Some(needle) = needle {
                            page.entries.retain(|e| needle.matches_entry(e));
                        }
                        Ok((page, listed))
                    })
                    .await?;
                    let next = this.update(cx, |this, cx| {
                        if searching { this.search_page(page, listed, cx) } else { this.folder_page(page, cx) }
                    });
                    match next {
                        Ok(Some(next)) => from = Some(next),
                        _ => return Ok(()),
                    }
                }
            }
            .await;
            if let Err(error) = ended {
                let _ = this.update(cx, |this, cx| this.listing_failed(searching, error, cx));
            }
        })
    }

    /// Add a page to the folder; the page to fetch now, if one is wanted.
    fn folder_page(&mut self, page: Page, cx: &mut Context<Self>) -> Option<String> {
        let arrived = if self.search.is_none() { self.take_expected(&page) } else { None };
        let Folder { rows, progress } = &mut self.folder;
        if let Some(name) = &arrived {
            progress.restore_only(name.clone());
        }
        let Progress::Loading { restore, .. } = &*progress else { return None };
        // Going on with a listing selects the name too, but doesn't scroll there.
        let select = restore.as_ref().or(arrived.as_ref());
        rows.add(page.entries, self.sort, Some(&self.needle), select, &mut self.selection);
        let restored = restore.is_some();
        let next = progress.page(rows.entries.len(), page.next);
        if next.is_none() && restored {
            self.scroll_to_cursor();
        }
        cx.notify();
        next
    }

    /// Add matches among `listed` objects to the search; the page to fetch now, if one is wanted.
    fn search_page(&mut self, page: Page, listed: u64, cx: &mut Context<Self>) -> Option<String> {
        let arrived = self.take_expected(&page);
        let Search { rows, progress, .. } = self.search.as_mut()?;
        if let Some(name) = &arrived {
            progress.restore_only(name.clone());
        }
        let SearchProgress::Loading { restore, .. } = &*progress else { return None };
        let select = restore.as_ref().or(arrived.as_ref());
        let room = SEARCH_LIMIT.saturating_sub(rows.entries.len());
        let full = page.entries.len() > room;
        rows.add(page.entries.into_iter().take(room), self.sort, None, select, &mut self.selection);
        cx.notify();
        progress.page(listed, full, page.next)
    }

    /// The expected name, when it has arrived with this page of the rows on show. The selection
    /// makes way for it.
    fn take_expected(&mut self, page: &Page) -> Option<HashSet<Box<str>>> {
        let expected = self.expected.take_if(|expected| {
            expected.location == self.location && page.entries.iter().any(|e| e.name == expected.name)
        })?;
        self.selection.clear();
        Some(HashSet::from([expected.name]))
    }

    fn listing_failed(&mut self, searching: bool, error: Error, cx: &mut Context<Self>) {
        if !searching {
            let restored = self.folder.progress.take_restore().is_some();
            self.folder.progress.fail(error);
            if restored {
                self.scroll_to_cursor();
            }
        } else if let Some(search) = &mut self.search {
            search.progress.fail(error);
        }
        cx.notify();
    }

    /// Go on with a folder listing that stopped before its end: one more page (after a failure,
    /// as far as it was to go), or with `all` every page left.
    fn load_more(&mut self, all: bool, cx: &mut Context<Self>) {
        let Folder { rows, progress } = &mut self.folder;
        let Some(from) = progress.rest().map(str::to_owned) else { return };
        let want = if all { usize::MAX } else { progress.wanted(rows.entries.len() + 1) };
        let task = Self::fetch(&self.location, None, Some(from.clone()), cx);
        *progress = Progress::Loading { from: Some(from), want, restore: None, task };
        cx.notify();
    }

    /// [`Self::load_more`] from a button in the list. The list itself clears the selection on
    /// clicks that reach it.
    fn click_load_more(&mut self, all: bool, window: &mut Window, cx: &mut Context<Self>) {
        cx.stop_propagation();
        window.focus(&self.focus, cx);
        self.load_more(all, cx);
    }

    fn rows(&self) -> &Rows {
        shown(&self.folder, &self.search)
    }

    /// The names a reload of the rows on show is selecting again, which it stops doing.
    fn take_restore(&mut self) -> Option<HashSet<Box<str>>> {
        match &mut self.search {
            Some(search) => search.progress.take_restore(),
            None => self.folder.progress.take_restore(),
        }
    }

    // ----- Navigation ------------------------------------------------------------------------

    pub fn navigate(&mut self, location: Location, window: &mut Window, cx: &mut Context<Self>) {
        if location == self.location {
            return;
        }
        let previous = std::mem::replace(&mut self.location, location);
        self.back.push(previous);
        self.forward.clear();
        self.location_changed(window, cx);
    }

    fn location_changed(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.filter.update(cx, |f, cx| f.set_value("", window, cx));
        self.needle = Needle::new("");
        if self.search.is_some() {
            self.show_search(None);
        }
        self.scroll.scroll_to_item(0, ScrollStrategy::Top);
        self.relist(1, Some(HashSet::new()), cx);
        cx.emit(TabEvent::Changed);
    }

    fn go_back(&mut self, _: &GoBack, window: &mut Window, cx: &mut Context<Self>) {
        if let Some(previous) = self.back.pop() {
            let current = std::mem::replace(&mut self.location, previous);
            self.forward.push(current);
            self.location_changed(window, cx);
        }
    }

    fn go_forward(&mut self, _: &GoForward, window: &mut Window, cx: &mut Context<Self>) {
        if let Some(next) = self.forward.pop() {
            let current = std::mem::replace(&mut self.location, next);
            self.back.push(current);
            self.location_changed(window, cx);
        }
    }

    fn go_up(&mut self, _: &GoUp, window: &mut Window, cx: &mut Context<Self>) {
        if self.search.is_some() {
            self.clear_search(window, cx);
            return;
        }
        if self.location.prefix.is_empty() {
            return;
        }
        let location = self.location.at(listing::parent_prefix(&self.location.prefix).to_owned());
        self.navigate(location, window, cx);
    }

    fn refresh(&mut self, _: &Refresh, _: &mut Window, cx: &mut Context<Self>) {
        self.reload(cx);
    }

    // ----- Filter and search -----------------------------------------------------------------

    fn set_filter(&mut self, text: &str, cx: &mut Context<Self>) {
        if self.search.as_ref().is_some_and(|s| s.query != text.trim()) {
            self.show_search(None);
        }
        let needle = Needle::new(text);
        let rows = &mut self.folder.rows;
        rows.view = listing::filter_indices(&rows.entries, &needle);
        listing::sort_indices(&rows.entries, &mut rows.view, self.sort);
        self.needle = needle;
        self.scroll.scroll_to_item(0, ScrollStrategy::Top);
        cx.notify();
    }

    /// Look for the filter text in every folder below this one.
    fn search_subfolders(&mut self, _: &SearchSubfolders, window: &mut Window, cx: &mut Context<Self>) {
        let query = self.filter.read(cx).value().trim().to_owned();
        if query.is_empty() {
            return;
        }
        let search = Self::list_search(&self.location, query, HashSet::new(), cx);
        self.show_search(Some(search));
        self.scroll.scroll_to_item(0, ScrollStrategy::Top);
        window.focus(&self.focus, cx);
        cx.notify();
    }

    fn list_search(location: &Location, query: String, restore: HashSet<Box<str>>, cx: &mut Context<Self>) -> Search {
        let task = Self::fetch(location, Some(Needle::new(&query)), None, cx);
        let progress = SearchProgress::Loading { scanned: 0, restore: Some(restore), task };
        Search { query, rows: Rows::default(), progress }
    }

    /// Go to a search, or back to the folder for `None`. Selected rows are positions in the
    /// listing on show, and so is what is expected there, so both start over.
    fn show_search(&mut self, search: Option<Search>) {
        self.take_restore();
        self.search = search;
        self.selection.clear();
        self.expected = None;
    }

    fn clear_search(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.filter.update(cx, |f, cx| f.set_value("", window, cx));
        self.show_search(None);
        self.set_filter("", cx);
    }

    fn focus_filter(&mut self, _: &FocusFilter, window: &mut Window, cx: &mut Context<Self>) {
        self.filter.update(cx, |f, cx| {
            f.focus(window, cx);
            f.select_all(window, cx);
        });
    }

    fn focus_list(&mut self, _: &FocusList, window: &mut Window, cx: &mut Context<Self>) {
        if self.selection.cursor().is_none() {
            self.move_cursor(0, false, cx);
        }
        window.focus(&self.focus, cx);
    }

    // ----- Sorting ---------------------------------------------------------------------------

    fn sort_by(&mut self, key: SortKey, cx: &mut Context<Self>) {
        self.sort = if self.sort.key == key {
            Sort { key, descending: !self.sort.descending }
        } else {
            Sort { key, descending: key != SortKey::Name }
        };
        for rows in [Some(&mut self.folder.rows), self.search.as_mut().map(|s| &mut s.rows)].into_iter().flatten() {
            listing::sort_indices(&rows.entries, &mut rows.view, self.sort);
        }
        cx.notify();
    }

    // ----- Selection -------------------------------------------------------------------------

    /// Change the selection as the user asked, given the rows on show in display order. A reload
    /// that is still selecting rows again stops doing so, or it would add them to what the user
    /// selected; and a name yet to be listed won't replace it.
    fn change_selection<R>(&mut self, change: impl FnOnce(&mut Selection, &[u32]) -> R) -> R {
        self.take_restore();
        let rows = shown(&self.folder, &self.search);
        let changed = change(&mut self.selection, &rows.view);
        let mut names = self.selection.rows().filter_map(|ix| rows.entries.get(ix as usize)).map(|e| &e.name);
        let selected = (names.next(), names.next());
        // Pointing at the row that is being renamed is not selecting something else.
        self.expected.take_if(|expected| match &expected.source {
            Source::Rename { row, .. } => expected.location != self.location || selected != (Some(row), None),
            Source::NewFolder => true,
        });
        changed
    }

    fn scroll_to_cursor(&self) {
        let position = self.selection.cursor().and_then(|row| self.rows().view.iter().position(|&ix| ix == row));
        if let Some(position) = position {
            self.scroll.scroll_to_item(position, ScrollStrategy::Nearest);
        }
    }

    /// Selected entries in display order.
    fn selected_entries(&self) -> Vec<&Entry> {
        let rows = self.rows();
        self.selection.in_view(&rows.view).map(|ix| &rows.entries[ix as usize]).collect()
    }

    fn item(&self, entry: &Entry) -> RemoteItem {
        RemoteItem { key: entry.key(&self.location.prefix), size: entry.size }
    }

    fn selected_items(&self) -> Vec<RemoteItem> {
        self.selected_entries().into_iter().map(|e| self.item(e)).collect()
    }

    /// What a drag starting on `entry` carries: the selection when the row is
    /// part of it, else just that row.
    fn dragged_items(&self, entry: u32) -> Vec<RemoteItem> {
        if self.selection.contains(entry) {
            return self.selected_items();
        }
        self.rows().entries.get(entry as usize).map(|e| vec![self.item(e)]).unwrap_or_default()
    }

    /// Move dragged rows into the folder `dest` (`""` for the bucket's top level).
    fn drop_rows(&mut self, rows: &DraggedRows, dest: String, window: &mut Window, cx: &mut Context<Self>) {
        // A drag can start under an open dialog, whose rows still take the press.
        if rows.tab.entity_id() != cx.entity_id() || window.has_active_dialog(cx) {
            return;
        }
        // `dest` is in the bucket the tab shows now.
        let Some(Dragged { from, items }) = rows.dragged.get().filter(|d| d.from.same_bucket(&self.location)) else {
            return;
        };
        let items: Vec<RemoteItem> =
            items.iter().filter(|item| !item.is_in(&dest) && !item.contains(&dest)).cloned().collect();
        if items.is_empty() {
            return;
        }
        self.change_selection(|selection, _| selection.clear());
        cx.notify();
        from.run_job(move |t, session, bucket| t.move_items(session, bucket, items, dest), window, cx);
    }

    fn click_row(&mut self, entry: u32, event: &ClickEvent, window: &mut Window, cx: &mut Context<Self>) {
        // The list itself clears the selection on clicks that reach it.
        cx.stop_propagation();
        window.focus(&self.focus, cx);
        let modifiers = event.modifiers();
        let click = if modifiers.shift {
            Click::Extend
        } else if modifiers.secondary(cx) {
            Click::Toggle
        } else {
            Click::Replace
        };
        self.change_selection(|selection, view| selection.click(entry, click, view));
        if event.click_count() >= 2 && click == Click::Replace {
            self.open_entry(entry, window, cx);
        }
        cx.notify();
    }

    fn right_click_row(&mut self, entry: u32, window: &mut Window, cx: &mut Context<Self>) {
        window.focus(&self.focus, cx);
        self.change_selection(|selection, _| selection.point_at(entry));
        cx.notify();
    }

    /// Move the cursor by `delta` rows (clamped); `extend` grows the selection.
    fn move_cursor(&mut self, delta: isize, extend: bool, cx: &mut Context<Self>) {
        // A key pressed before a reload lists its first rows selects nothing.
        if self.rows().view.is_empty() {
            return;
        }
        if let Some(position) = self.change_selection(|selection, view| selection.step(delta, extend, view)) {
            self.scroll.scroll_to_item(position, ScrollStrategy::Nearest);
            cx.notify();
        }
    }

    fn picked(&self) -> Picked {
        self.selected_entries().iter().fold(Picked::default(), |mut picked, e| {
            if e.is_folder() {
                picked.folders += 1;
            } else {
                picked.files += 1;
            }
            picked
        })
    }

    fn select_all(&mut self, _: &SelectAll, _: &mut Window, cx: &mut Context<Self>) {
        if self.rows().view.is_empty() {
            return;
        }
        self.change_selection(Selection::select_all);
        cx.notify();
    }

    fn clear_selection(&mut self, _: &ClearSelection, window: &mut Window, cx: &mut Context<Self>) {
        if self.selected_entries().is_empty() && self.search.is_some() {
            self.clear_search(window, cx);
            return;
        }
        self.change_selection(|selection, _| selection.clear());
        cx.notify();
    }

    // ----- Opening ---------------------------------------------------------------------------

    fn open_entry(&mut self, entry: u32, window: &mut Window, cx: &mut Context<Self>) {
        let Some(e) = self.rows().entries.get(entry as usize).cloned() else {
            return;
        };
        if e.is_folder() {
            self.navigate(self.location.at(e.key(&self.location.prefix)), window, cx);
            window.focus(&self.focus, cx);
            return;
        }
        let item = self.item(&e);
        let cache = AppState::global(cx).read(cx).paths.open_cache_dir();
        self.location.run_job(move |t, session, bucket| t.open(session, bucket, item, cache), window, cx);
    }

    fn open_selected(&mut self, _: &Open, window: &mut Window, cx: &mut Context<Self>) {
        let entries: Vec<u32> = self.selection.in_view(&self.rows().view).collect();
        match entries.as_slice() {
            [] => {}
            [one] => self.open_entry(*one, window, cx),
            many => {
                for &entry in many {
                    let e = self.rows().entries[entry as usize].clone();
                    if e.is_folder() {
                        cx.emit(TabEvent::OpenInNewTab(self.location.at(e.key(&self.location.prefix))));
                    } else {
                        self.open_entry(entry, window, cx);
                    }
                }
            }
        }
    }

    fn open_in_new_tab(&mut self, _: &OpenInNewTab, _: &mut Window, cx: &mut Context<Self>) {
        let folders: Vec<Location> = self
            .selected_entries()
            .into_iter()
            .filter(|e| e.is_folder())
            .map(|e| self.location.at(e.key(&self.location.prefix)))
            .collect();
        for location in folders {
            cx.emit(TabEvent::OpenInNewTab(location));
        }
    }

    // ----- Commands --------------------------------------------------------------------------

    fn download(&mut self, _: &Download, window: &mut Window, cx: &mut Context<Self>) {
        let items = self.selected_items();
        if items.is_empty() {
            return;
        }
        let dest = AppState::global(cx)
            .read(cx)
            .config
            .settings
            .download_dir
            .clone()
            .or_else(dirs::download_dir)
            .or_else(dirs::home_dir)
            .unwrap_or_else(|| PathBuf::from("."));
        self.location.run_job(move |t, session, bucket| t.download(session, bucket, items, dest), window, cx);
    }

    fn download_to(&mut self, _: &DownloadTo, window: &mut Window, cx: &mut Context<Self>) {
        let items = self.selected_items();
        if items.is_empty() {
            return;
        }
        let picked = cx.prompt_for_paths(PathPromptOptions {
            files: false,
            directories: true,
            multiple: false,
            prompt: Some("Download here".into()),
        });
        let from = self.location.clone();
        cx.spawn_in(window, async move |_, cx| {
            let result = picked.await;
            let _ = cx.update(|window, cx| {
                let Some(dest) = chosen_paths(result, window, cx).and_then(|mut p| p.pop()) else { return };
                from.run_job(move |t, session, bucket| t.download(session, bucket, items, dest), window, cx);
            });
        })
        .detach();
    }

    fn upload_files(&mut self, _: &UploadFiles, window: &mut Window, cx: &mut Context<Self>) {
        self.prompt_upload(false, window, cx);
    }

    fn upload_folder(&mut self, _: &UploadFolder, window: &mut Window, cx: &mut Context<Self>) {
        self.prompt_upload(true, window, cx);
    }

    fn prompt_upload(&mut self, folders: bool, window: &mut Window, cx: &mut Context<Self>) {
        let picked = cx.prompt_for_paths(PathPromptOptions {
            files: !folders,
            directories: folders,
            multiple: true,
            prompt: Some("Upload".into()),
        });
        let into = self.location.clone();
        cx.spawn_in(window, async move |this, cx| {
            let result = picked.await;
            let _ = cx.update(|window, cx| {
                if let Some(paths) = chosen_paths(result, window, cx) {
                    Self::upload(this, paths, into, window, cx);
                }
            });
        })
        .detach();
    }

    /// Upload local paths into the folder `into`, asking before replacing
    /// objects or folders with the same name. `tab` may have gone on to
    /// another folder, or be closed.
    fn upload(tab: WeakEntity<Self>, paths: Vec<PathBuf>, into: Location, window: &mut Window, cx: &mut App) {
        if paths.is_empty() {
            return;
        }
        let names = paths.iter().filter_map(|p| p.file_name().map(|n| n.to_string_lossy().into_owned())).collect();
        let (folder, place, count) = (into.clone(), into.path(), paths.len());
        let ask = move |clashes: Clashes, window: &mut Window, cx: &mut App| {
            let start = move |window: &mut Window, cx: &mut App| {
                let (prefix, paths) = (into.prefix.clone(), paths.clone());
                into.run_job(move |t, session, bucket| t.upload(session, bucket, prefix, paths), window, cx);
            };
            let Clashes { taken, unchecked } = clashes;
            match unchecked {
                None if taken.is_empty() => start(window, cx),
                None => dialogs::confirm_replace(taken, &place, "Uploading", start, window, cx),
                // Keys may be allowed to write and nothing else.
                Some(error) if error.kind() == ErrorKind::AccessDenied => {
                    let (these, names) =
                        if count - taken.len() == 1 { ("this name is", "name") } else { ("these names are", "names") };
                    let known = match taken.as_slice() {
                        [] => format!("Bucky couldn't check whether {these} taken in “{place}”."),
                        [one] => {
                            format!("“{one}” already exists in “{place}”. Bucky couldn't check the other {names}.")
                        }
                        [first, more @ ..] => format!(
                            "“{first}” and {} more already exist in “{place}”. Bucky couldn't check the other {names}.",
                            more.len()
                        ),
                    };
                    dialogs::confirm_danger(
                        "Upload without checking?".to_owned(),
                        format!("{known} Uploading replaces anything of the same name."),
                        "Upload",
                        start,
                        window,
                        cx,
                    );
                }
                Some(error) => dialogs::notify_error(window, cx, &error),
            }
        };
        Self::find_clashes(tab, names, folder, ask, window, cx);
    }

    /// Tell `then` which of `names` the folder `location` already has. Unless
    /// `tab` shows it and has listed all of it, the provider is asked about
    /// the names that aren't listed.
    fn find_clashes(
        tab: WeakEntity<Self>,
        names: Vec<String>,
        location: Location,
        then: impl FnOnce(Clashes, &mut Window, &mut App) + 'static,
        window: &mut Window,
        cx: &mut App,
    ) {
        // The caller may be the tab, which can't be read before it is done.
        window.defer(cx, move |window, cx| {
            let (mut taken, unknown) = match tab.upgrade().map(|tab| tab.read(cx)) {
                Some(tab) if tab.location == location => {
                    tab.folder.progress.sort_names(&tab.folder.rows.entries, names)
                }
                _ => (Vec::new(), names),
            };
            let found = (!unknown.is_empty()).then(|| Self::look_up(unknown, &location, cx));
            window
                .spawn(cx, async move |cx| {
                    let unchecked = match found {
                        Some(found) => found.await.map(|found| taken.extend(found)).err(),
                        None => None,
                    };
                    let _ = cx.update(|window, cx| then(Clashes { taken, unchecked }, window, cx));
                })
                .detach();
        });
    }

    /// Ask the provider which of `names` are objects or folders in `location`.
    fn look_up(names: Vec<String>, location: &Location, cx: &mut App) -> Task<Result<Vec<String>, Error>> {
        let (bucket, prefix) = (location.bucket.clone(), location.prefix.clone());
        app_state::with_session(
            &location.connection_id,
            move |session| async move {
                let mut checks = futures::stream::iter(names)
                    .map(|name| {
                        let (session, bucket, key) = (session.clone(), bucket.clone(), format!("{prefix}{name}"));
                        async move {
                            let taken = session.exists(&bucket, &key).await?
                                || session.exists(&bucket, &format!("{key}/")).await?;
                            Ok::<_, Error>(taken.then_some(name))
                        }
                    })
                    .buffer_unordered(8);
                let mut found = Vec::new();
                while let Some(name) = checks.next().await {
                    found.extend(name?);
                }
                Ok(found)
            },
            cx,
        )
    }

    /// Remember the selection for Paste, in this tab or any other.
    fn copy_items(&mut self, _: &CopyItems, window: &mut Window, cx: &mut Context<Self>) {
        let items = self.selected_items();
        if items.is_empty() {
            return;
        }
        let count = items.len() as u64;
        let copied =
            Copied { connection_id: self.location.connection_id.clone(), bucket: self.location.bucket.clone(), items };
        AppState::global(cx).update(cx, |app, _| app.clipboard = Some(copied));
        let them = if count == 1 { "it" } else { "them" };
        window.push_notification(
            format!("{} copied. Paste {them} in any folder.", format::plural(count, "item", "items")),
            cx,
        );
    }

    /// Copy what Copy picked into the current folder. Items that are in this
    /// folder already are duplicated; before any other replaces an object or
    /// folder of the same name, ask.
    fn paste_items(&mut self, _: &PasteItems, window: &mut Window, cx: &mut Context<Self>) {
        let Some(copied) = AppState::global(cx).read(cx).clipboard.clone() else {
            return;
        };
        let here = self.location.clone();
        let same_bucket = copied.connection_id == here.connection_id && copied.bucket == here.bucket;
        let names = copied
            .items
            .iter()
            .filter(|item| !(same_bucket && item.is_in(&here.prefix)))
            .map(|item| listing::key_label(&item.key).to_owned())
            .collect();
        let ask = {
            let here = here.clone();
            move |clashes: Clashes, window: &mut Window, cx: &mut App| match clashes {
                Clashes { unchecked: Some(error), .. } => dialogs::notify_error(window, cx, &error),
                Clashes { taken, .. } if taken.is_empty() => Self::start_paste(copied, here, false, window, cx),
                Clashes { taken, .. } => dialogs::confirm_replace(
                    taken,
                    &here.path(),
                    "Pasting",
                    move |window, cx| Self::start_paste(copied.clone(), here.clone(), true, window, cx),
                    window,
                    cx,
                ),
            }
        };
        Self::find_clashes(cx.weak_entity(), names, here, ask, window, cx);
    }

    /// Copy `copied` into the folder `into`, once the connection it comes
    /// from is ready. `replace` allows overwriting what the folder has.
    fn start_paste(copied: Copied, into: Location, replace: bool, window: &mut Window, cx: &mut App) {
        let source = app_state::session(&copied.connection_id, cx);
        window
            .spawn(cx, async move |cx| {
                let source = source.await;
                cx.update(|window, cx| match source {
                    Ok(session) => {
                        let source = CopySource { session, bucket: copied.bucket, items: copied.items };
                        let prefix = into.prefix.clone();
                        into.run_job(
                            move |t, dest, bucket| t.copy_items(source, dest, bucket, prefix, replace),
                            window,
                            cx,
                        );
                    }
                    Err(error) => dialogs::notify_error(window, cx, &error),
                })
                .ok();
            })
            .detach();
    }

    fn new_folder(&mut self, _: &NewFolder, window: &mut Window, cx: &mut Context<Self>) {
        let this = cx.entity().downgrade();
        let parent = self.location.clone();
        let existing: HashSet<String> = self.folder.rows.entries.iter().map(|e| e.display_name().to_owned()).collect();
        dialogs::prompt_name(
            dialogs::NamePrompt {
                title: "New folder".into(),
                label: "Folder name".into(),
                initial: String::new(),
                select_stem: false,
                confirm: "Create".into(),
                rules: dialogs::NameRules::Path,
                taken: existing,
            },
            move |name, window, cx| {
                Self::create_folder(this.clone(), name, parent.clone(), window, cx);
            },
            window,
            cx,
        );
    }

    fn create_folder(tab: WeakEntity<Self>, name: String, parent: Location, window: &mut Window, cx: &mut App) {
        let bucket = parent.bucket.clone();
        let key = format!("{}{}/", parent.prefix, name.trim_end_matches('/'));
        let top: Box<str> = top_name(&key[parent.prefix.len()..]).into();
        let expected = Expected { location: parent.clone(), name: top.clone(), source: Source::NewFolder };
        let _ = tab.update(cx, |tab, _| tab.expected = Some(expected));
        let created = app_state::with_session(
            &parent.connection_id,
            move |session| async move { session.create_folder(&bucket, &key).await },
            cx,
        );
        window
            .spawn(cx, async move |cx| {
                let result = created.await;
                let _ = cx.update(|window, cx| {
                    if let Err(error) = &result {
                        dialogs::notify_error(window, cx, error);
                    }
                    let _ = tab.update(cx, |tab, cx| match result {
                        Ok(()) if tab.location == parent => tab.reload(cx),
                        // Listed when the tab returns to it.
                        Ok(()) => {}
                        Err(_) => {
                            let added = Expected { location: parent, name: top, source: Source::NewFolder };
                            tab.expected.take_if(|expected| *expected == added);
                        }
                    });
                });
            })
            .detach();
    }

    fn rename(&mut self, _: &Rename, window: &mut Window, cx: &mut Context<Self>) {
        let selection = self.selected_entries();
        let [entry] = selection.as_slice() else {
            return;
        };
        let entry = (*entry).clone();
        let from = self.item(&entry);
        let taken: HashSet<String> = if self.search.is_none() {
            self.folder.rows.entries.iter().map(|e| e.display_name().to_owned()).collect()
        } else {
            HashSet::new()
        };
        let this = cx.entity().downgrade();
        let is_folder = entry.is_folder();
        let (location, searching, row) = (self.location.clone(), self.search.is_some(), entry.name.clone());
        dialogs::prompt_name(
            dialogs::NamePrompt {
                title: if is_folder { "Rename folder".into() } else { "Rename".into() },
                label: "New name".into(),
                initial: entry.base_name().to_owned(),
                select_stem: !is_folder,
                confirm: "Rename".into(),
                rules: dialogs::NameRules::Path,
                taken,
            },
            move |new_name, window, cx| {
                let to_key = from.renamed(&new_name);
                if to_key == from.key {
                    return;
                }
                let from = from.clone();
                // Searches list what is in subfolders, folders only the subfolder.
                let name = to_key.strip_prefix(&location.prefix).unwrap_or(&to_key);
                let name = if searching { name } else { top_name(name) };
                let (location, name, row) = (location.clone(), name.into(), row.clone());
                let (started, job) = oneshot::channel();
                let rename = move |t: &Arc<Transfers>, session, bucket| {
                    let id = t.rename(session, bucket, from, new_name);
                    let _ = started.send(id);
                    id
                };
                location.run_job(rename, window, cx);
                let this = this.clone();
                cx.spawn(async move |cx| {
                    let Ok(job) = job.await else { return };
                    let source = Source::Rename { row, job };
                    let _ = this.update(cx, |this, _| this.expected = Some(Expected { location, name, source }));
                })
                .detach();
            },
            window,
            cx,
        );
    }

    fn delete(&mut self, _: &Delete, window: &mut Window, cx: &mut Context<Self>) {
        let items = self.selected_items();
        if items.is_empty() {
            return;
        }
        let names: Vec<String> = self.selected_entries().iter().map(|e| e.display_name().to_owned()).collect();
        let folders = self.picked().folders > 0;
        let this = cx.entity().downgrade();
        let location = self.location.clone();
        dialogs::confirm_delete(
            names,
            folders,
            move |window, cx| {
                let items = items.clone();
                let _ = this.update(cx, |this, _| {
                    if this.location == location {
                        this.change_selection(|selection, _| selection.clear());
                    }
                });
                location.run_job(move |t, session, bucket| t.delete(session, bucket, items), window, cx);
            },
            window,
            cx,
        );
    }

    fn properties(&mut self, _: &Properties, window: &mut Window, cx: &mut Context<Self>) {
        let selection = self.selected_entries();
        let [entry] = selection.as_slice() else {
            return;
        };
        let item = self.item(entry);
        let this = cx.entity().downgrade();
        let on_saved = move |cx: &mut App| {
            let _ = this.update(cx, |this, cx| this.reload(cx));
        };
        let (connection_id, bucket) = (self.location.connection_id.clone(), self.location.bucket.clone());
        properties::show(connection_id, bucket, item, on_saved, window, cx);
    }

    fn calculate_size(&mut self, _: &CalculateSize, window: &mut Window, cx: &mut Context<Self>) {
        let folder_name = |e: &Entry| e.is_folder().then(|| e.name.clone());
        let mut folders: Vec<Box<str>> = self.selected_entries().into_iter().filter_map(folder_name).collect();
        if folders.is_empty() {
            let rows = self.rows();
            folders = rows.view.iter().filter_map(|&ix| folder_name(&rows.entries[ix as usize])).collect();
        }
        let location = &self.location;
        self.folder_sizes.count(folders, |folders| Self::count_sizes(location, folders, window, cx));
        cx.notify();
    }

    /// Count what is in each of `folders`, names in `location`, until the task is dropped.
    fn count_sizes(
        location: &Location,
        folders: Vec<Box<str>>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Task<()> {
        let session = app_state::session(&location.connection_id, cx);
        let (bucket, prefix) = (location.bucket.clone(), location.prefix.clone());
        cx.spawn_in(window, async move |this, cx| {
            let session = match session.await {
                Ok(session) => session,
                Err(error) => {
                    let _ = this.update_in(cx, |this, window, cx| {
                        this.folder_sizes.give_up(&folders);
                        dialogs::notify_error(window, cx, &error);
                        cx.notify();
                    });
                    return;
                }
            };
            // Requests run on, page after page, when nobody waits for them any more. This ends
            // them with the task.
            let (_running, stopped) = oneshot::channel::<Infallible>();
            let stopped = stopped.shared();
            let mut sizes = futures::stream::iter(folders)
                .map(|name| {
                    let (session, bucket, folder) = (session.clone(), bucket.clone(), format!("{prefix}{name}"));
                    let stopped = stopped.clone();
                    let size = bucky_core::spawn(async move {
                        match future::select(pin!(session.usage(&bucket, &folder)), stopped).await {
                            Either::Left((size, _)) => size,
                            Either::Right(_) => Err(Error::cancelled()),
                        }
                    });
                    async move { (name, size.await) }
                })
                .buffer_unordered(4);
            while let Some((name, size)) = sizes.next().await {
                let _ = this.update(cx, |this, cx| {
                    this.folder_sizes.counted(name, size.ok());
                    cx.notify();
                });
            }
        })
    }

    fn copy_uri(&mut self, _: &CopyUri, _: &mut Window, cx: &mut Context<Self>) {
        let (bucket, prefix) = (&self.location.bucket, &self.location.prefix);
        let mut uris: Vec<String> =
            self.selected_entries().iter().map(|e| format!("s3://{bucket}/{}", e.key(prefix))).collect();
        if uris.is_empty() {
            uris.push(self.location.s3_uri());
        }
        cx.write_to_clipboard(ClipboardItem::new_string(uris.join("\n")));
    }

    fn copy_link(&mut self, _: &CopyLink, window: &mut Window, cx: &mut Context<Self>) {
        let selection = self.selected_entries();
        let [entry] = selection.as_slice() else {
            return;
        };
        if entry.is_folder() {
            return;
        }
        let key = entry.key(&self.location.prefix);
        let (connection_id, bucket) = (self.location.connection_id.clone(), self.location.bucket.clone());
        dialogs::copy_link(connection_id, bucket, key, window, cx);
    }

    // ----- Text for the status bar -----------------------------------------------------------

    /// "1,204 items · 3.4 GiB" and, when there is a selection, its summary.
    pub fn status_text(&self) -> (String, Option<String>) {
        let rows = self.rows();
        let shown = rows.view.len() as u64;
        let bytes: u64 = rows.view.iter().map(|&ix| rows.entries[ix as usize].size).sum();
        let mut summary = match &self.search {
            Some(search) => {
                let mut text = format::plural(shown, "result", "results");
                match &search.progress {
                    SearchProgress::Loading { scanned, .. } => {
                        text.push_str(&format!(" · searched {}", format::plural(*scanned, "object", "objects")));
                    }
                    SearchProgress::Truncated => {
                        text.push_str(" · showing the first matches, refine the search to see more");
                    }
                    SearchProgress::Complete | SearchProgress::Failed(_) => {}
                }
                text
            }
            None => format::plural(shown, "item", "items"),
        };
        if bytes > 0 {
            summary.push_str(&format!(" · {}", format::size(bytes)));
        }
        if self.search.is_none() {
            let partial = self.folder.progress.rest().is_some();
            if !self.needle.is_empty() {
                let loaded = if partial { " loaded, more not loaded" } else { "" };
                summary.push_str(&format!(" (of {}{loaded})", format::count(rows.entries.len() as u64)));
            } else if partial {
                summary.push_str(" · more not loaded");
            }
        }
        let selection = self.selected_entries();
        let selected = (!selection.is_empty()).then(|| {
            let bytes: u64 = selection.iter().map(|e| e.size).sum();
            let mut text = format!("{} selected", format::count(selection.len() as u64));
            if bytes > 0 {
                text.push_str(&format!(" · {}", format::size(bytes)));
            }
            text
        });
        (summary, selected)
    }

    // ----- Rendering -------------------------------------------------------------------------

    fn render_toolbar(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = cx.theme().clone();
        let picked = self.picked();
        let (has_selection, single, single_file) = (picked.any(), picked.single(), picked.single_file());
        let focus = self.focus.clone();

        let mut path: Vec<(String, String)> = vec![(self.location.bucket.clone(), String::new())];
        path.extend(
            listing::breadcrumbs(&self.location.prefix)
                .into_iter()
                .map(|(label, prefix)| (label.to_owned(), prefix.to_owned())),
        );
        let last = path.len() - 1;
        let drop_bg = theme.drop_target;
        let mut crumbs = h_flex().gap_0p5().text_sm().min_w_0();
        for (ix, (label, prefix)) in path.into_iter().enumerate() {
            let is_last = ix == last;
            let drop_prefix = prefix.clone();
            if ix > 0 {
                crumbs = crumbs.child(
                    Icon::new(IconName::ChevronRight).size_3p5().flex_shrink_0().text_color(theme.muted_foreground),
                );
            }
            crumbs = crumbs.child(
                div()
                    .id(("crumb", ix))
                    .px_1()
                    .rounded(theme.radius)
                    .truncate()
                    .when(ix == 0 && !is_last, |this| this.flex_shrink_0())
                    .text_color(if is_last { theme.foreground } else { theme.muted_foreground })
                    .cursor_pointer()
                    .hover(|s| s.text_color(theme.foreground))
                    .child(label)
                    .on_click(cx.listener(move |this, _, window, cx| {
                        let mut location = this.location.clone();
                        location.prefix = prefix.clone();
                        this.navigate(location, window, cx);
                    }))
                    .when(!is_last || self.search.is_some(), |this| {
                        this.drag_over::<DraggedRows>(move |s, _, _, _| s.bg(drop_bg)).on_drop(cx.listener(
                            move |this, rows: &DraggedRows, window, cx| {
                                this.drop_rows(rows, drop_prefix.clone(), window, cx)
                            },
                        ))
                    }),
            );
        }

        let nav = h_flex()
            .gap_1()
            .child(
                Button::new("back")
                    .ghost()
                    .small()
                    .icon(IconName::ArrowLeft)
                    .tooltip("Back")
                    .disabled(self.back.is_empty())
                    .on_click(dispatch(&focus, GoBack)),
            )
            .child(
                Button::new("forward")
                    .ghost()
                    .small()
                    .icon(IconName::ArrowRight)
                    .tooltip("Forward")
                    .disabled(self.forward.is_empty())
                    .on_click(dispatch(&focus, GoForward)),
            )
            .child(
                Button::new("up")
                    .ghost()
                    .small()
                    .icon(IconName::ArrowUp)
                    .tooltip("Parent folder")
                    .disabled(self.location.prefix.is_empty() && self.search.is_none())
                    .on_click(dispatch(&focus, GoUp)),
            )
            .child(
                Button::new("refresh")
                    .ghost()
                    .small()
                    .icon(IconName::RefreshCw)
                    .tooltip("Refresh")
                    .on_click(dispatch(&focus, Refresh)),
            );

        let filter = div().w_64().key_context(FILTER).child(
            Input::new(&self.filter)
                .small()
                .prefix(Icon::new(IconName::Search).small().text_color(theme.muted_foreground))
                .cleanable(true),
        );

        let upload =
            Button::new("upload").small().icon(IconName::Upload).label("Upload").dropdown_caret(true).dropdown_menu({
                let focus = focus.clone();
                move |menu, _, _| {
                    menu.action_context(focus.clone())
                        .menu_with_icon("Files…", IconName::File, Box::new(UploadFiles))
                        .menu_with_icon("Folder…", IconName::Folder, Box::new(UploadFolder))
                }
            });

        let more =
            Button::new("more").ghost().small().icon(IconName::Ellipsis).tooltip("More actions").dropdown_menu({
                let focus = focus.clone();
                move |menu, _, cx| {
                    let can_paste = AppState::global(cx).read(cx).clipboard.is_some();
                    menu.action_context(focus.clone())
                        .menu_with_icon_and_disabled("Copy", IconName::Copy, Box::new(CopyItems), !has_selection)
                        .menu_with_icon_and_disabled(
                            "Paste",
                            IconName::ClipboardPaste,
                            Box::new(PasteItems),
                            !can_paste,
                        )
                        .separator()
                        .menu_with_icon_and_disabled("Copy link…", IconName::Link, Box::new(CopyLink), !single_file)
                        .menu_with_icon("Copy S3 URI", IconName::Copy, Box::new(CopyUri))
                        .separator()
                        .menu_with_icon("Calculate folder sizes", IconName::Calculator, Box::new(CalculateSize))
                        .menu_with_icon_and_disabled("Properties", IconName::Info, Box::new(Properties), !single)
                        .separator()
                        .menu_with_icon_and_disabled(
                            "Download to…",
                            IconName::FolderDown,
                            Box::new(DownloadTo),
                            !has_selection,
                        )
                }
            });

        v_flex()
            .border_b_1()
            .border_color(theme.border)
            .child(
                h_flex()
                    .px_2()
                    .py_1()
                    .gap_2()
                    .child(nav)
                    .child(div().flex_1().min_w_0().overflow_hidden().child(crumbs))
                    .child(filter),
            )
            .child(
                h_flex()
                    .px_2()
                    .pb_1()
                    .gap_1()
                    .child(upload)
                    .child(
                        Button::new("new-folder")
                            .ghost()
                            .small()
                            .icon(IconName::FolderPlus)
                            .label("New folder")
                            .on_click(dispatch(&focus, NewFolder)),
                    )
                    .child(div().w_px().h_5().mx_1().bg(theme.border))
                    .child(
                        Button::new("download")
                            .ghost()
                            .small()
                            .icon(IconName::Download)
                            .label("Download")
                            .disabled(!has_selection)
                            .on_click(dispatch(&focus, Download)),
                    )
                    .child(
                        Button::new("rename")
                            .ghost()
                            .small()
                            .icon(IconName::Pencil)
                            .label("Rename")
                            .disabled(!single)
                            .on_click(dispatch(&focus, Rename)),
                    )
                    .child(
                        Button::new("delete")
                            .ghost()
                            .small()
                            .icon(IconName::Trash)
                            .label("Delete")
                            .disabled(!has_selection)
                            .on_click(dispatch(&focus, Delete)),
                    )
                    .child(more)
                    .child(div().flex_1())
                    .when_some(self.search.as_ref(), |this, search| {
                        let loading = matches!(search.progress, SearchProgress::Loading { .. });
                        this.child(
                            h_flex()
                                .gap_2()
                                .text_sm()
                                .text_color(theme.muted_foreground)
                                .when(loading, |this| this.child(Spinner::new().small()))
                                .child(SharedString::from(format!("Search results for “{}”", search.query)))
                                .child(
                                    Button::new("clear-search")
                                        .ghost()
                                        .xsmall()
                                        .label("Back to folder")
                                        .on_click(cx.listener(|this, _, window, cx| this.clear_search(window, cx))),
                                ),
                        )
                    })
                    .when(self.search.is_none() && !self.needle.is_empty(), |this| {
                        this.child(
                            Button::new("search-subfolders")
                                .ghost()
                                .xsmall()
                                .icon(IconName::FolderSearch)
                                .label("Search subfolders too")
                                .tooltip("Press Enter in the filter field")
                                .on_click(dispatch(&focus, SearchSubfolders)),
                        )
                    }),
            )
    }

    fn render_header(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = cx.theme();
        let sort = self.sort;
        let column = |id: &'static str, label: &'static str, key: SortKey, cx: &mut Context<Self>| {
            let arrow =
                (sort.key == key).then_some(if sort.descending { IconName::ChevronDown } else { IconName::ChevronUp });
            h_flex()
                .id(id)
                .gap_1()
                .cursor_pointer()
                .hover(|s| s.text_color(cx.theme().foreground))
                .child(label)
                .when_some(arrow, |this, icon| this.child(Icon::new(icon).xsmall()))
                .on_click(cx.listener(move |this, _, _, cx| this.sort_by(key, cx)))
        };
        h_flex()
            .h_8()
            .px_3()
            .gap_3()
            .flex_shrink_0()
            .border_b_1()
            .border_color(theme.border)
            .text_xs()
            .font_medium()
            .text_color(theme.muted_foreground)
            .child(div().flex_1().min_w_0().child(column("sort-name", "Name", SortKey::Name, cx)))
            .child(h_flex().w_24().justify_end().child(column("sort-size", "Size", SortKey::Size, cx)))
            .child(h_flex().w_40().child(column("sort-modified", "Modified", SortKey::Modified, cx)))
    }

    fn render_rows(
        &mut self,
        range: Range<usize>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Vec<gpui_kit::AnyElement> {
        // Scrolling near the end of a partly listed folder fetches its next page. A filter or
        // search shortens the list, so reaching its end says nothing about the folder's.
        if self.search.is_none()
            && self.needle.is_empty()
            && range.end + LOAD_AHEAD >= self.folder.rows.view.len()
            && matches!(self.folder.progress, Progress::Partial { .. })
        {
            let this = cx.entity().downgrade();
            cx.defer(move |cx| {
                let _ = this.update(cx, |this, cx| this.load_more(false, cx));
            });
        }
        let theme = cx.theme().clone();
        let in_search = self.search.is_some();
        let focus = self.focus.clone();
        let list_focused = self.focus.is_focused(window);
        let tab = cx.entity().downgrade();
        let base = self.location.prefix.as_str();
        let rows = self.rows();
        range
            .filter_map(|pos| rows.view.get(pos).map(|&ix| (pos, ix)))
            .map(|(_, ix)| {
                let entry = &rows.entries[ix as usize];
                let selected = self.selection.contains(ix);
                let is_cursor = self.selection.cursor() == Some(ix);
                let (icon, icon_color) = entry_icon(entry, &theme);
                let size_text: SharedString = if entry.is_folder() {
                    match self.folder_sizes.get(&entry.name) {
                        Some(FolderSize::Counting(_)) => "Counting…".into(),
                        Some(FolderSize::Done { bytes, .. }) => format::size(*bytes).into(),
                        Some(FolderSize::Failed) => "Unknown".into(),
                        None => "—".into(),
                    }
                } else {
                    format::size(entry.size).into()
                };
                // A file found by a search can have the name of a folder that was counted.
                let size_tooltip = match self.folder_sizes.get(&entry.name).filter(|_| entry.is_folder()) {
                    Some(FolderSize::Done { objects, bytes }) => Some(format!(
                        "{} · {} bytes",
                        format::plural(*objects, "object", "objects"),
                        format::count(*bytes)
                    )),
                    _ if !entry.is_folder() => Some(format!("{} bytes", format::count(entry.size))),
                    _ => None,
                };
                let modified: SharedString =
                    if entry.modified > 0 { format::datetime(entry.modified).into() } else { "".into() };
                let (parent, name) = if in_search {
                    let display = entry.display_name();
                    match display.rsplit_once('/') {
                        Some((parent, name)) => (Some(format!("{parent}/")), name.to_owned()),
                        None => (None, display.to_owned()),
                    }
                } else {
                    (None, entry.display_name().to_owned())
                };
                let bg = if selected { Some(theme.list_active_border.opacity(0.2)) } else { None };
                let focus = focus.clone();
                let folder_key = entry.is_folder().then(|| entry.key(base));
                let drop_bg = theme.drop_target;
                h_flex()
                    .id(("row", ix as u64))
                    .w_full()
                    .h_7()
                    .px_3()
                    .gap_3()
                    .text_sm()
                    .when_some(bg, |this, bg| this.bg(bg))
                    .when(!selected, |this| this.hover(|s| s.bg(theme.list_hover)))
                    .when(is_cursor && list_focused, |this| this.border_1().border_color(theme.list_active_border))
                    .on_mouse_down(
                        MouseButton::Right,
                        cx.listener(move |this, _: &MouseDownEvent, window, cx| this.right_click_row(ix, window, cx)),
                    )
                    .on_click(
                        cx.listener(move |this, event: &ClickEvent, window, cx| this.click_row(ix, event, window, cx)),
                    )
                    .on_drag(DraggedRows::new(tab.clone(), ix), |rows, _, _, cx| {
                        let dragged = rows.start(cx);
                        let (label, folder) = dragged.map(|d| drag_label(&d.items)).unwrap_or_default();
                        if let Some(Dragged { from, items }) = dragged {
                            drag_out::started(from.connection_id.clone(), from.bucket.clone(), items.clone(), cx);
                        }
                        cx.new(|cx| {
                            // Released however the drag ends: dropped, let go, or finished elsewhere.
                            cx.on_release(|_, cx| drag_out::ended(cx)).detach();
                            DragPreview { label, folder }
                        })
                    })
                    .external_drag_payload(|_: &DraggedRows, window, cx| drag_out::leaving(window, cx))
                    .when_some(folder_key, |row, dest| {
                        row.drag_over::<DraggedRows>(move |s, _, _, _| s.bg(drop_bg)).on_drop(cx.listener(
                            move |this, rows: &DraggedRows, window, cx| this.drop_rows(rows, dest.clone(), window, cx),
                        ))
                    })
                    .child(
                        h_flex()
                            .flex_1()
                            .min_w_0()
                            .gap_2()
                            .child(Icon::new(icon).small().text_color(icon_color))
                            .when_some(parent, |this, parent| {
                                this.child(div().min_w_0().truncate().text_color(theme.muted_foreground).child(parent))
                            })
                            .child(div().flex_shrink_0().max_w_full().truncate().child(name)),
                    )
                    .child(
                        div()
                            .id(("size", ix as u64))
                            .w_24()
                            .text_right()
                            .text_color(theme.muted_foreground)
                            .child(size_text)
                            .when_some(size_tooltip, |this, tip| {
                                this.tooltip(move |window, cx| {
                                    gpui_kit::component::tooltip::Tooltip::new(tip.clone()).build(window, cx)
                                })
                            }),
                    )
                    .child(div().w_40().text_color(theme.muted_foreground).truncate().child(modified))
                    .context_menu({
                        let tab = cx.entity().downgrade();
                        move |menu, _, cx| {
                            let picked = tab.upgrade().map_or(Picked::default(), |t| t.read(cx).picked());
                            let can_paste = AppState::global(cx).read(cx).clipboard.is_some();
                            row_menu(menu, focus.clone(), picked, can_paste)
                        }
                    })
                    .into_any_element()
            })
            .collect()
    }

    /// What stands in for the rows while none are on show.
    fn render_no_rows(&self, cx: &mut Context<Self>) -> gpui_kit::AnyElement {
        let theme = cx.theme().clone();
        let message = |icon: IconName, title: String, detail: String| {
            v_flex()
                .size_full()
                .items_center()
                .justify_center()
                .gap_2()
                .p_8()
                .text_color(theme.muted_foreground)
                .child(Icon::new(icon).large())
                .child(div().text_color(theme.foreground).child(title))
                .child(div().text_sm().text_center().max_w_96().child(detail))
        };
        let waiting = |text: &'static str| {
            v_flex()
                .size_full()
                .items_center()
                .justify_center()
                .gap_2()
                .text_color(theme.muted_foreground)
                .child(Spinner::new())
                .child(text)
        };
        let failed = |error: &Error| {
            message(IconName::CircleAlert, "Couldn't open this folder".to_owned(), error.message().to_owned()).child(
                h_flex()
                    .gap_2()
                    .child(Button::new("retry").label("Try again").on_click(dispatch(&self.focus, Refresh))),
            )
        };
        if let Some(search) = &self.search {
            return match &search.progress {
                SearchProgress::Loading { .. } => waiting("Searching…"),
                SearchProgress::Failed(error) => failed(error),
                SearchProgress::Truncated | SearchProgress::Complete => message(
                    IconName::SearchX,
                    "No matches".to_owned(),
                    "Nothing below this folder has that in its name.".to_owned(),
                ),
            }
            .into_any_element();
        }
        let listed = self.folder.rows.entries.len();
        let no_matches_yet = |detail: String| {
            message(
                IconName::SearchX,
                format!("No matches in the first {}", format::plural(listed as u64, "item", "items")),
                detail,
            )
            .child(
                Button::new("load-all")
                    .label("Load all and filter")
                    .on_click(cx.listener(|this, _, window, cx| this.click_load_more(true, window, cx))),
            )
        };
        match &self.folder.progress {
            Progress::Loading { .. } => waiting("Loading…"),
            Progress::Failed { error, .. } if listed == 0 => failed(error),
            Progress::Failed { error, .. } => no_matches_yet(format!("The listing stopped early: {}", error.message())),
            Progress::Partial { .. } => {
                no_matches_yet("The rest of this folder isn't loaded, so the filter hasn't looked there.".to_owned())
            }
            Progress::Complete if self.needle.is_empty() => message(
                IconName::FolderOpen,
                "This folder is empty".to_owned(),
                "Drop files here, or use Upload.".to_owned(),
            ),
            Progress::Complete => message(
                IconName::SearchX,
                "No matches in this folder".to_owned(),
                "Press Enter in the filter field to search subfolders too.".to_owned(),
            ),
        }
        .into_any_element()
    }

    fn render_body(&mut self, cx: &mut Context<Self>) -> gpui_kit::AnyElement {
        let theme = cx.theme().clone();
        let count = self.rows().view.len();
        if count == 0 {
            return self.render_no_rows(cx);
        }
        let stopped = |error: &Error| format!("The listing stopped early: {}", error.message());
        // Only a folder can go on from where it stopped.
        let failed = match (&self.search, &self.folder.progress) {
            (Some(Search { progress: SearchProgress::Failed(error), .. }), _) => Some((stopped(error), false)),
            (None, Progress::Failed { error, .. }) => Some((stopped(error), true)),
            _ => None,
        };
        let loaded = format::count(self.folder.rows.entries.len() as u64);
        let filtering = !self.needle.is_empty();
        let partial = match &self.folder.progress {
            _ if self.search.is_some() => None,
            Progress::Loading { .. } | Progress::Complete => None,
            _ if filtering => Some(format!("Only the first {loaded} items are filtered. The rest isn't loaded.")),
            Progress::Partial { .. } => Some(format!("The first {loaded} are listed. Scroll down for more.")),
            Progress::Failed { .. } => Some(format!("The first {loaded} are listed. The rest isn't loaded.")),
        };
        v_flex()
            .size_full()
            .child(self.render_header(cx))
            .child(
                div()
                    .flex_1()
                    .min_h_0()
                    .relative()
                    .child(
                        uniform_list(
                            "rows",
                            count,
                            cx.processor(|this, range, window, cx| this.render_rows(range, window, cx)),
                        )
                        .track_scroll(&self.scroll)
                        .size_full(),
                    )
                    .vertical_scrollbar(&self.scroll),
            )
            .when_some(failed, |this, (error, can_go_on)| {
                let go_on = can_go_on.then(|| {
                    Button::new("go-on")
                        .xsmall()
                        .label("Try again")
                        .on_click(cx.listener(|this, _, window, cx| this.click_load_more(false, window, cx)))
                });
                this.child(
                    h_flex().px_3().py_1().gap_2().text_xs().text_color(theme.danger).child(error).children(go_on),
                )
            })
            .when_some(partial, |this, text| {
                this.child(
                    h_flex()
                        .px_3()
                        .py_1()
                        .gap_2()
                        .flex_shrink_0()
                        .border_t_1()
                        .border_color(theme.border)
                        .text_xs()
                        .text_color(if filtering { theme.warning } else { theme.muted_foreground })
                        .child(text)
                        .child(
                            Button::new("load-all")
                                .xsmall()
                                .when(!filtering, |this| this.ghost())
                                .label(if filtering { "Load all and filter" } else { "Load all" })
                                .tooltip("List the whole folder, so sorting and the filter cover all of it")
                                .on_click(cx.listener(|this, _, window, cx| this.click_load_more(true, window, cx))),
                        ),
                )
            })
            .into_any_element()
    }
}

/// What the selection holds, which decides the commands that apply to it.
#[derive(Debug, Clone, Copy, Default)]
struct Picked {
    files: usize,
    folders: usize,
}

impl Picked {
    fn any(self) -> bool {
        self.files + self.folders > 0
    }

    fn single(self) -> bool {
        self.files + self.folders == 1
    }

    fn single_file(self) -> bool {
        self.files == 1 && self.folders == 0
    }
}

/// The commands for the rows under the pointer, fitted to the selection.
/// Paste needs something copied first.
fn row_menu(menu: PopupMenu, focus: FocusHandle, picked: Picked, can_paste: bool) -> PopupMenu {
    let (single, single_file, folders) = (picked.single(), picked.single_file(), picked.folders);
    menu.action_context(focus)
        .when(single || folders > 0, |m| m.menu_with_icon("Open", IconName::ExternalLink, Box::new(Open)))
        .when(folders > 0, |m| m.menu("Open in new tab", Box::new(OpenInNewTab)))
        .separator()
        .menu_with_icon("Download", IconName::Download, Box::new(Download))
        .menu_with_icon("Download to…", IconName::FolderDown, Box::new(DownloadTo))
        .separator()
        .menu_with_icon("Copy", IconName::Copy, Box::new(CopyItems))
        .menu_with_icon_and_disabled("Paste", IconName::ClipboardPaste, Box::new(PasteItems), !can_paste)
        .separator()
        .when(single_file, |m| m.menu_with_icon("Copy link…", IconName::Link, Box::new(CopyLink)))
        .menu_with_icon("Copy S3 URI", IconName::Copy, Box::new(CopyUri))
        .separator()
        .when(single, |m| m.menu_with_icon("Rename…", IconName::Pencil, Box::new(Rename)))
        .when(folders > 0, |m| m.menu_with_icon("Calculate size", IconName::Calculator, Box::new(CalculateSize)))
        .when(single, |m| m.menu_with_icon("Properties", IconName::Info, Box::new(Properties)))
        .separator()
        .menu_with_icon("Delete…", IconName::Trash, Box::new(Delete))
}

fn entry_icon(entry: &Entry, theme: &gpui_kit::component::Theme) -> (IconName, gpui_kit::Hsla) {
    if entry.is_folder() {
        return (IconName::Folder, theme.blue);
    }
    let ext = entry.name.rsplit_once('.').map(|(_, e)| e.to_ascii_lowercase()).unwrap_or_default();
    let icon = match ext.as_str() {
        "png" | "jpg" | "jpeg" | "gif" | "webp" | "svg" | "bmp" | "ico" | "avif" | "heic" | "tif" | "tiff" => {
            IconName::FileImage
        }
        "mp4" | "mov" | "mkv" | "webm" | "avi" | "m4v" => IconName::FilePlay,
        "mp3" | "wav" | "flac" | "ogg" | "m4a" | "aac" | "opus" => IconName::FileMusic,
        "zip" | "gz" | "tgz" | "xz" | "zst" | "bz2" | "7z" | "rar" | "tar" => IconName::FileArchive,
        "csv" | "tsv" | "xlsx" | "xls" | "ods" | "parquet" => IconName::FileSpreadsheet,
        "rs" | "js" | "ts" | "py" | "go" | "java" | "c" | "h" | "cpp" | "json" | "toml" | "yaml" | "yml" | "xml"
        | "html" | "css" | "sh" | "sql" => IconName::FileCode,
        "txt" | "md" | "log" | "pdf" | "doc" | "docx" | "rtf" | "odt" => IconName::FileText,
        _ => IconName::File,
    };
    (icon, theme.muted_foreground)
}

/// What a folder lists for `name`, relative to it: `a/b.txt` → `a/`.
fn top_name(name: &str) -> &str {
    name.split_inclusive('/').next().unwrap_or(name)
}

/// The rows on show: search results while searching, else the folder.
fn shown<'a>(folder: &'a Folder, search: &'a Option<Search>) -> &'a Rows {
    search.as_ref().map_or(&folder.rows, |s| &s.rows)
}

/// A click handler that runs `action` on the file list, as its key binding does.
fn dispatch(
    focus: &FocusHandle,
    action: impl gpui_kit::Action,
) -> impl Fn(&ClickEvent, &mut Window, &mut App) + 'static {
    let focus = focus.clone();
    move |_, window, cx| focus.dispatch_action(&action, window, cx)
}

impl Render for BrowserTab {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = cx.theme().clone();
        v_flex()
            .size_full()
            .min_w_0()
            // Commands work from the filter field too; keys bound to the file
            // list's context only fire while the list has focus.
            .on_action(cx.listener(Self::go_back))
            .on_action(cx.listener(Self::go_forward))
            .on_action(cx.listener(Self::go_up))
            .on_action(cx.listener(Self::refresh))
            .on_action(cx.listener(Self::focus_filter))
            .on_action(cx.listener(Self::search_subfolders))
            .on_action(cx.listener(Self::focus_list))
            .on_action(cx.listener(Self::select_all))
            .on_action(cx.listener(Self::clear_selection))
            .on_action(cx.listener(|this, _: &SelectPrevious, _, cx| this.move_cursor(-1, false, cx)))
            .on_action(cx.listener(|this, _: &SelectNext, _, cx| this.move_cursor(1, false, cx)))
            .on_action(cx.listener(|this, _: &ExtendPrevious, _, cx| this.move_cursor(-1, true, cx)))
            .on_action(cx.listener(|this, _: &ExtendNext, _, cx| this.move_cursor(1, true, cx)))
            .on_action(cx.listener(|this, _: &SelectFirst, _, cx| this.move_cursor(isize::MIN / 2, false, cx)))
            .on_action(cx.listener(|this, _: &SelectLast, _, cx| this.move_cursor(isize::MAX / 2, false, cx)))
            .on_action(cx.listener(|this, _: &PageUp, _, cx| this.move_cursor(-PAGE_ROWS, false, cx)))
            .on_action(cx.listener(|this, _: &PageDown, _, cx| this.move_cursor(PAGE_ROWS, false, cx)))
            .on_action(cx.listener(Self::open_selected))
            .on_action(cx.listener(Self::open_in_new_tab))
            .on_action(cx.listener(Self::download))
            .on_action(cx.listener(Self::download_to))
            .on_action(cx.listener(Self::upload_files))
            .on_action(cx.listener(Self::upload_folder))
            .on_action(cx.listener(Self::new_folder))
            .on_action(cx.listener(Self::rename))
            .on_action(cx.listener(Self::delete))
            .on_action(cx.listener(Self::properties))
            .on_action(cx.listener(Self::calculate_size))
            .on_action(cx.listener(Self::copy_uri))
            .on_action(cx.listener(Self::copy_items))
            .on_action(cx.listener(Self::paste_items))
            .on_action(cx.listener(Self::copy_link))
            .child(self.render_toolbar(cx))
            .child(
                div()
                    .id("file-list")
                    .key_context(FILE_LIST)
                    .track_focus(&self.focus)
                    .flex_1()
                    .min_h_0()
                    .on_click(cx.listener(|this, event: &ClickEvent, window, cx| {
                        // A click on empty space below the rows.
                        if !event.modifiers().secondary(cx) && !event.modifiers().shift {
                            this.change_selection(|selection, _| selection.clear());
                            cx.notify();
                        }
                        window.focus(&this.focus, cx);
                    }))
                    .drag_over::<ExternalPaths>(move |style, _, _, _| style.bg(theme.drop_target))
                    .on_drop(cx.listener(|this, paths: &ExternalPaths, window, cx| {
                        Self::upload(cx.weak_entity(), paths.paths().to_vec(), this.location.clone(), window, cx);
                    }))
                    .child(self.render_body(cx)),
            )
    }
}

/// The paths picked in a file dialog, or `None` when it was dismissed. When
/// the dialog could not open at all (no desktop portal), say so.
fn chosen_paths<E: std::fmt::Display, C>(
    result: Result<Result<Option<Vec<PathBuf>>, E>, C>,
    window: &mut Window,
    cx: &mut App,
) -> Option<Vec<PathBuf>> {
    match result {
        Ok(Ok(paths)) => paths.filter(|p| !p.is_empty()),
        Ok(Err(error)) => {
            let error = Error::new(
                ErrorKind::Local,
                format!("The file dialog couldn't open. Is xdg-desktop-portal installed? ({error})"),
            );
            dialogs::notify_error(window, cx, &error);
            None
        }
        Err(_) => None,
    }
}
