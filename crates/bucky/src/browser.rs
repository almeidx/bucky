//! One tab: a folder of a bucket, its listing, selection and commands.

use std::collections::{HashMap, HashSet};
use std::ops::Range;
use std::path::PathBuf;
use std::sync::Arc;

use bucky_core::error::{Error, ErrorKind};
use bucky_core::format;
use bucky_core::listing::{self, Entry, Needle, Sort, SortKey};
use bucky_core::selection::{Click, Selection};
use bucky_core::session::Session;
use bucky_core::transfers::{CopySource, JobId, JobScope, RemoteItem, Transfers};
use futures::StreamExt;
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
use crate::transfers_ui::start_job;
use crate::{dialogs, drag_out, properties};

/// Rows being dragged to another folder, or out of the window: the row the
/// drag started on, and through it the selection, resolved when they are
/// dropped.
pub struct DraggedRows {
    tab: WeakEntity<BrowserTab>,
    entry: u32,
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

    /// The same bucket, at `prefix`.
    fn at(&self, prefix: String) -> Self {
        Self { prefix, ..self.clone() }
    }
}

#[derive(Debug, Clone)]
enum Status {
    Loading,
    Ready,
    Failed(Error),
}

/// Rows from the provider, and the sorted, filtered order they are shown in.
struct Listing {
    entries: Vec<Entry>,
    view: Vec<u32>,
    status: Status,
    /// Where the provider continues when the listing stopped before its end.
    more: Option<String>,
}

impl Listing {
    fn new() -> Self {
        Self { entries: Vec::new(), view: Vec::new(), status: Status::Loading, more: None }
    }
}

/// The listing a load fills.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Target {
    Folder,
    Search,
}

struct Search {
    query: String,
    listing: Listing,
    scanned: u64,
    truncated: bool,
    _task: Task<()>,
}

#[derive(Debug, Clone)]
enum FolderSize {
    Counting,
    Done { objects: u64, bytes: u64 },
    Failed,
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
    folder: Listing,
    search: Option<Search>,
    sort: Sort,
    filter: Entity<InputState>,
    needle: Needle,
    /// Rows of the active listing (indices into its `entries`).
    selection: Selection,
    folder_sizes: HashMap<Box<str>, FolderSize>,
    scroll: UniformListScrollHandle,
    focus: FocusHandle,
    _load: Option<Task<()>>,
    /// A name to select once the next reload lists it.
    select_after_reload: Option<Box<str>>,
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
        let mut tab = Self {
            location,
            back: Vec::new(),
            forward: Vec::new(),
            folder: Listing::new(),
            search: None,
            sort: Sort::default(),
            filter,
            needle: Needle::new(""),
            selection: Selection::default(),
            folder_sizes: HashMap::new(),
            scroll: UniformListScrollHandle::new(),
            focus: cx.focus_handle().tab_stop(true),
            _load: None,
            select_after_reload: None,
            _subscriptions: vec![subscription],
        };
        tab.reload(cx);
        tab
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
    /// repeat the search when one is shown, keeping the selection by name (or
    /// selecting the name set with [`Self::select_after_reload`]).
    pub fn reload(&mut self, cx: &mut Context<Self>) {
        let keep: HashSet<Box<str>> = match self.select_after_reload.take() {
            Some(name) => HashSet::from([name]),
            None => {
                let listing = self.listing();
                self.selection
                    .rows()
                    .filter_map(|ix| listing.entries.get(ix as usize))
                    .map(|e| e.name.clone())
                    .collect()
            }
        };
        self.selection.clear();
        self.folder_sizes.clear();
        let want = self.folder.entries.len().max(1);
        self.folder = Listing::new();
        match self.search.as_ref().map(|s| s.query.clone()) {
            Some(query) => {
                self._load = Some(self.load(Target::Folder, None, HashSet::new(), None, want, cx));
                self.start_search(query, keep, cx);
            }
            None => self._load = Some(self.load(Target::Folder, None, keep, None, want, cx)),
        }
        cx.notify();
    }

    /// Fill `target` page by page, starting at the page `from` names. A folder
    /// stops once it holds `want` rows and keeps the rest for
    /// [`Self::load_more`]. A search lists every folder below this one and
    /// keeps names containing `needle`; rows named in `keep` are selected.
    fn load(
        &mut self,
        target: Target,
        needle: Option<String>,
        keep: HashSet<Box<str>>,
        from: Option<String>,
        want: usize,
        cx: &mut Context<Self>,
    ) -> Task<()> {
        let session = app_state::session(&self.location.connection_id, cx);
        let (bucket, prefix) = (self.location.bucket.clone(), self.location.prefix.clone());
        let recursive = target == Target::Search;
        let needle = needle.map(|text| Arc::new(Needle::new(&text)));
        cx.spawn(async move |this, cx| {
            let session = match session.await {
                Ok(session) => session,
                Err(error) => {
                    let _ = this.update(cx, |this, cx| this.listing_failed(target, error, cx));
                    return;
                }
            };
            let mut token = from;
            let mut scanned = 0u64;
            loop {
                let (session, bucket, prefix, needle) =
                    (session.clone(), bucket.clone(), prefix.clone(), needle.clone());
                let page = bucky_core::spawn(async move {
                    let mut page = session.list_page(&bucket, &prefix, recursive, token).await?;
                    let listed = page.entries.len() as u64;
                    if let Some(needle) = needle {
                        page.entries.retain(|e| needle.matches_entry(e));
                    }
                    Ok((page, listed))
                });
                let (page, listed) = match page.await {
                    Ok(found) => found,
                    Err(error) => {
                        let _ = this.update(cx, |this, cx| this.listing_failed(target, error, cx));
                        break;
                    }
                };
                scanned += listed;
                let next =
                    this.update(cx, |this, cx| this.append(target, page.entries, page.next, scanned, want, &keep, cx));
                match next {
                    Ok(Some(next)) => token = Some(next),
                    _ => break,
                }
            }
            let _ = this.update(cx, |this, cx| this.listing_done(target, cx));
        })
    }

    /// Add a page to `target`, `scanned` objects into the listing; the page
    /// to fetch next, if one is wanted now.
    #[allow(clippy::too_many_arguments)]
    fn append(
        &mut self,
        target: Target,
        entries: Vec<Entry>,
        mut next: Option<String>,
        scanned: u64,
        want: usize,
        keep: &HashSet<Box<str>>,
        cx: &mut Context<Self>,
    ) -> Option<String> {
        let sort = self.sort;
        // Rows of a listing not on show (a folder still loading under a search) aren't selectable.
        let shown = target == Target::Search || self.search.is_none();
        let (listing, needle, room) = match target {
            Target::Folder => (&mut self.folder, Some(&self.needle), usize::MAX),
            Target::Search => {
                let search = self.search.as_mut()?;
                search.scanned = scanned;
                search.truncated |= search.listing.entries.len() + entries.len() > SEARCH_LIMIT;
                if search.truncated {
                    next = None;
                }
                let room = SEARCH_LIMIT.saturating_sub(search.listing.entries.len());
                (&mut search.listing, None, room)
            }
        };
        let start = listing.entries.len() as u32;
        let mut added = Vec::new();
        for (offset, entry) in entries.into_iter().take(room).enumerate() {
            let ix = start + offset as u32;
            if shown && keep.contains(&entry.name) {
                self.selection.restore(ix);
            }
            if needle.is_none_or(|needle| needle.matches_entry(&entry)) {
                added.push(ix);
            }
            listing.entries.push(entry);
        }
        listing::merge_sorted(&listing.entries, &mut listing.view, added, sort);
        if target == Target::Folder && listing.entries.len() >= want {
            listing.more = next.take();
        }
        cx.notify();
        next
    }

    /// Continue a folder listing that stopped early: one more page, or with
    /// `all` every page left.
    fn load_more(&mut self, all: bool, cx: &mut Context<Self>) {
        let Some(from) = self.folder.more.take() else { return };
        self.folder.status = Status::Loading;
        let want = if all { usize::MAX } else { self.folder.entries.len() + 1 };
        self._load = Some(self.load(Target::Folder, None, HashSet::new(), Some(from), want, cx));
        cx.notify();
    }

    fn listing_failed(&mut self, target: Target, error: Error, cx: &mut Context<Self>) {
        if let Some(listing) = self.listing_mut(target) {
            listing.status = Status::Failed(error);
            cx.notify();
        }
    }

    fn listing_done(&mut self, target: Target, cx: &mut Context<Self>) {
        let Some(listing) = self.listing_mut(target) else { return };
        if matches!(listing.status, Status::Loading) {
            listing.status = Status::Ready;
        }
        if target == Target::Folder
            && self.search.is_none()
            && let Some(pos) = self.selection.cursor().and_then(|c| self.position_of(c))
        {
            self.scroll.scroll_to_item(pos, ScrollStrategy::Nearest);
        }
        cx.notify();
    }

    fn listing_mut(&mut self, target: Target) -> Option<&mut Listing> {
        match target {
            Target::Folder => Some(&mut self.folder),
            Target::Search => self.search.as_mut().map(|s| &mut s.listing),
        }
    }

    fn listing(&self) -> &Listing {
        active(&self.folder, &self.search)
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
        self.show_search(None);
        self.folder = Listing::new();
        self.scroll.scroll_to_item(0, ScrollStrategy::Top);
        self.reload(cx);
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
        let mut view = listing::filter_indices(&self.folder.entries, &needle);
        listing::sort_indices(&self.folder.entries, &mut view, self.sort);
        self.folder.view = view;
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
        self.start_search(query, HashSet::new(), cx);
        self.scroll.scroll_to_item(0, ScrollStrategy::Top);
        window.focus(&self.focus, cx);
        cx.notify();
    }

    fn start_search(&mut self, query: String, keep: HashSet<Box<str>>, cx: &mut Context<Self>) {
        let task = self.load(Target::Search, Some(query.clone()), keep, None, usize::MAX, cx);
        self.show_search(Some(Search { query, listing: Listing::new(), scanned: 0, truncated: false, _task: task }));
    }

    /// Show search results, or the folder for `None`. Selected rows are
    /// positions in the listing on show, so the selection starts over.
    fn show_search(&mut self, search: Option<Search>) {
        self.search = search;
        self.selection.clear();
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
        let sort = self.sort;
        listing::sort_indices(&self.folder.entries, &mut self.folder.view, sort);
        if let Some(search) = self.search.as_mut() {
            listing::sort_indices(&search.listing.entries, &mut search.listing.view, sort);
        }
        cx.notify();
    }

    // ----- Selection -------------------------------------------------------------------------

    fn position_of(&self, entry: u32) -> Option<usize> {
        self.listing().view.iter().position(|&ix| ix == entry)
    }

    /// Selected entries in display order.
    fn selected_entries(&self) -> Vec<&Entry> {
        let listing = self.listing();
        self.selection.in_view(&listing.view).map(|ix| &listing.entries[ix as usize]).collect()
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
        self.listing().entries.get(entry as usize).map(|e| vec![self.item(e)]).unwrap_or_default()
    }

    /// Move dragged rows into the folder `dest` (`""` for the bucket's top level).
    fn drop_rows(&mut self, rows: &DraggedRows, dest: String, window: &mut Window, cx: &mut Context<Self>) {
        // A drag can start under an open dialog, whose rows still take the press.
        if rows.tab.entity_id() != cx.entity_id() || window.has_active_dialog(cx) {
            return;
        }
        let items: Vec<RemoteItem> = self
            .dragged_items(rows.entry)
            .into_iter()
            .filter(|item| !item.is_in(&dest) && !item.contains(&dest))
            .collect();
        if items.is_empty() {
            return;
        }
        self.selection.clear();
        cx.notify();
        self.run_job(move |t, session, bucket| t.move_items(session, bucket, items, dest), window, cx);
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
        self.selection.click(entry, click, &active(&self.folder, &self.search).view);
        if event.click_count() >= 2 && click == Click::Replace {
            self.open_entry(entry, window, cx);
        }
        cx.notify();
    }

    fn right_click_row(&mut self, entry: u32, window: &mut Window, cx: &mut Context<Self>) {
        window.focus(&self.focus, cx);
        self.selection.point_at(entry);
        cx.notify();
    }

    /// Move the cursor by `delta` rows (clamped); `extend` grows the selection.
    fn move_cursor(&mut self, delta: isize, extend: bool, cx: &mut Context<Self>) {
        if let Some(position) = self.selection.step(delta, extend, &active(&self.folder, &self.search).view) {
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
        self.selection.select_all(&active(&self.folder, &self.search).view);
        cx.notify();
    }

    fn clear_selection(&mut self, _: &ClearSelection, window: &mut Window, cx: &mut Context<Self>) {
        if self.selected_entries().is_empty() && self.search.is_some() {
            self.clear_search(window, cx);
            return;
        }
        self.selection.clear();
        cx.notify();
    }

    // ----- Opening ---------------------------------------------------------------------------

    fn open_entry(&mut self, entry: u32, window: &mut Window, cx: &mut Context<Self>) {
        let Some(e) = self.listing().entries.get(entry as usize).cloned() else {
            return;
        };
        if e.is_folder() {
            self.navigate(self.location.at(e.key(&self.location.prefix)), window, cx);
            window.focus(&self.focus, cx);
            return;
        }
        let item = self.item(&e);
        let cache = AppState::global(cx).read(cx).paths.open_cache_dir();
        self.run_job(move |t, session, bucket| t.open(session, bucket, item, cache), window, cx);
    }

    fn open_selected(&mut self, _: &Open, window: &mut Window, cx: &mut Context<Self>) {
        let entries: Vec<u32> = self.selection.in_view(&self.listing().view).collect();
        match entries.as_slice() {
            [] => {}
            [one] => self.open_entry(*one, window, cx),
            many => {
                for &entry in many {
                    let e = self.listing().entries[entry as usize].clone();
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

    /// Start a transfer in this tab's bucket.
    fn run_job(
        &self,
        start: impl FnOnce(&Arc<Transfers>, Arc<Session>, String) -> JobId + 'static,
        window: &mut Window,
        cx: &mut App,
    ) {
        let bucket = self.location.bucket.clone();
        start_job(&self.location.connection_id, move |t, session| start(t, session, bucket), window, cx);
    }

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
        self.run_job(move |t, session, bucket| t.download(session, bucket, items, dest), window, cx);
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
        cx.spawn_in(window, async move |this, cx| {
            let result = picked.await;
            let _ = this.update_in(cx, |this, window, cx| {
                let Some(dest) = chosen_paths(result, window, cx).and_then(|mut p| p.pop()) else { return };
                this.run_job(move |t, session, bucket| t.download(session, bucket, items, dest), window, cx);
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
        cx.spawn_in(window, async move |this, cx| {
            let result = picked.await;
            let _ = this.update_in(cx, |this, window, cx| {
                if let Some(paths) = chosen_paths(result, window, cx) {
                    this.upload(paths, window, cx);
                }
            });
        })
        .detach();
    }

    /// Upload local paths into the current folder, asking before replacing
    /// objects or folders with the same name.
    pub fn upload(&mut self, paths: Vec<PathBuf>, window: &mut Window, cx: &mut Context<Self>) {
        if paths.is_empty() {
            return;
        }
        let names = paths.iter().filter_map(|p| p.file_name().map(|n| n.to_string_lossy().into_owned())).collect();
        self.find_clashes(
            names,
            move |this, clashes, window, cx| this.confirm_upload(paths, clashes, window, cx),
            window,
            cx,
        );
    }

    /// Hand `then` those of `names` the current folder already has. Where
    /// part of the folder isn't listed, the provider is asked about the rest.
    fn find_clashes(
        &mut self,
        names: Vec<String>,
        then: impl FnOnce(&mut Self, Vec<String>, &mut Window, &mut Context<Self>) + 'static,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let existing: HashSet<&str> = self.folder.entries.iter().map(|e| e.display_name()).collect();
        let (clashes, unlisted): (Vec<String>, Vec<String>) =
            names.into_iter().partition(|name| existing.contains(name.as_str()));
        if self.folder.more.is_none() || unlisted.is_empty() {
            then(self, clashes, window, cx);
            return;
        }
        // Part of the folder isn't listed, so ask the provider about the other names.
        let location = self.location.clone();
        let (bucket, prefix) = (location.bucket.clone(), location.prefix.clone());
        let found = app_state::with_session(
            &location.connection_id,
            move |session| async move {
                let mut checks = futures::stream::iter(unlisted)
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
        );
        cx.spawn_in(window, async move |this, cx| {
            let result = found.await;
            let _ = this.update_in(cx, |this, window, cx| match result {
                Ok(_) if this.location != location => {}
                Ok(found) => {
                    let mut clashes = clashes;
                    clashes.extend(found);
                    then(this, clashes, window, cx);
                }
                Err(error) => dialogs::notify_error(window, cx, &error),
            });
        })
        .detach();
    }

    fn confirm_upload(
        &mut self,
        paths: Vec<PathBuf>,
        clashes: Vec<String>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        if clashes.is_empty() {
            self.start_upload(paths, window, cx);
            return;
        }
        let this = cx.entity().downgrade();
        dialogs::confirm_replace(
            clashes,
            "Uploading",
            move |window, cx| {
                let paths = paths.clone();
                let _ = this.update(cx, |this, cx| this.start_upload(paths, window, cx));
            },
            window,
            cx,
        );
    }

    fn start_upload(&mut self, paths: Vec<PathBuf>, window: &mut Window, cx: &mut Context<Self>) {
        let prefix = self.location.prefix.clone();
        self.run_job(move |t, session, bucket| t.upload(session, bucket, prefix, paths), window, cx);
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
        let here = &self.location;
        let same_bucket = copied.connection_id == here.connection_id && copied.bucket == here.bucket;
        let names = copied
            .items
            .iter()
            .filter(|item| !(same_bucket && item.is_in(&here.prefix)))
            .map(|item| listing::key_label(&item.key).to_owned())
            .collect();
        self.find_clashes(
            names,
            move |this, clashes, window, cx| this.confirm_paste(copied, clashes, window, cx),
            window,
            cx,
        );
    }

    fn confirm_paste(&mut self, copied: Copied, clashes: Vec<String>, window: &mut Window, cx: &mut Context<Self>) {
        if clashes.is_empty() {
            self.start_paste(copied, false, window, cx);
            return;
        }
        let this = cx.entity().downgrade();
        dialogs::confirm_replace(
            clashes,
            "Pasting",
            move |window, cx| {
                let copied = copied.clone();
                let _ = this.update(cx, |this, cx| this.start_paste(copied, true, window, cx));
            },
            window,
            cx,
        );
    }

    /// Copy `copied` into the current folder, once the connection it comes
    /// from is ready. `replace` allows overwriting what the folder has.
    fn start_paste(&mut self, copied: Copied, replace: bool, window: &mut Window, cx: &mut Context<Self>) {
        let Location { connection_id, bucket, prefix } = self.location.clone();
        let source = app_state::session(&copied.connection_id, cx);
        cx.spawn_in(window, async move |_, cx| {
            let source = source.await;
            cx.update(|window, cx| match source {
                Ok(session) => {
                    let source = CopySource { session, bucket: copied.bucket, items: copied.items };
                    start_job(
                        &connection_id,
                        move |t, dest| t.copy_items(source, dest, bucket, prefix, replace),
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
        let existing: HashSet<String> = self.folder.entries.iter().map(|e| e.display_name().to_owned()).collect();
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
                let _ = this.update(cx, |this, cx| this.create_folder(name, window, cx));
            },
            window,
            cx,
        );
    }

    fn create_folder(&mut self, name: String, window: &mut Window, cx: &mut Context<Self>) {
        let bucket = self.location.bucket.clone();
        let key = format!("{}{}/", self.location.prefix, name.trim_end_matches('/'));
        let select = format!("{}/", name.split('/').next().unwrap_or(&name));
        let created = app_state::with_session(
            &self.location.connection_id,
            move |session| async move { session.create_folder(&bucket, &key).await },
            cx,
        );
        cx.spawn_in(window, async move |this, cx| {
            let result = created.await;
            let _ = this.update_in(cx, |this, window, cx| match result {
                Ok(()) => {
                    this.select_after_reload = Some(select.into());
                    this.reload(cx);
                }
                Err(error) => dialogs::notify_error(window, cx, &error),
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
            self.folder.entries.iter().map(|e| e.display_name().to_owned()).collect()
        } else {
            HashSet::new()
        };
        let this = cx.entity().downgrade();
        let is_folder = entry.is_folder();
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
            move |name, window, cx| {
                let to_key = from.renamed(&name);
                if to_key == from.key {
                    return;
                }
                let from = from.clone();
                let _ = this.update(cx, |this, cx| {
                    this.select_after_reload = to_key.strip_prefix(&this.location.prefix).map(Into::into);
                    this.run_job(move |t, session, bucket| t.rename(session, bucket, from, name), window, cx);
                });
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
        dialogs::confirm_delete(
            names,
            folders,
            move |window, cx| {
                let items = items.clone();
                let _ = this.update(cx, |this, cx| {
                    this.selection.clear();
                    this.run_job(move |t, session, bucket| t.delete(session, bucket, items), window, cx);
                });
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
        let mut folders: Vec<Entry> = self.selected_entries().into_iter().filter(|e| e.is_folder()).cloned().collect();
        if folders.is_empty() {
            let listing = self.listing();
            folders = listing
                .view
                .iter()
                .map(|&ix| &listing.entries[ix as usize])
                .filter(|e| e.is_folder())
                .cloned()
                .collect();
        }
        if folders.is_empty() {
            return;
        }
        for folder in &folders {
            self.folder_sizes.insert(folder.name.clone(), FolderSize::Counting);
        }
        cx.notify();
        let session = app_state::session(&self.location.connection_id, cx);
        let (bucket, location) = (self.location.bucket.clone(), self.location.clone());
        cx.spawn_in(window, async move |this, cx| {
            let session = match session.await {
                Ok(session) => session,
                Err(error) => {
                    let _ = this.update_in(cx, |this, window, cx| {
                        this.folder_sizes.clear();
                        dialogs::notify_error(window, cx, &error);
                        cx.notify();
                    });
                    return;
                }
            };
            let mut sizes = futures::stream::iter(folders)
                .map(|folder| {
                    let (session, bucket, prefix) = (session.clone(), bucket.clone(), folder.key(&location.prefix));
                    async move {
                        (folder.name, bucky_core::spawn(async move { session.usage(&bucket, &prefix).await }).await)
                    }
                })
                .buffer_unordered(4);
            while let Some((name, result)) = sizes.next().await {
                let alive = this.update(cx, |this, cx| {
                    if this.location != location {
                        return false;
                    }
                    let size = match result {
                        Ok((objects, bytes)) => FolderSize::Done { objects, bytes },
                        Err(_) => FolderSize::Failed,
                    };
                    this.folder_sizes.insert(name, size);
                    cx.notify();
                    true
                });
                if !matches!(alive, Ok(true)) {
                    break;
                }
            }
        })
        .detach();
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
        let listing = self.listing();
        let shown = listing.view.len() as u64;
        let bytes: u64 = listing.view.iter().map(|&ix| listing.entries[ix as usize].size).sum();
        let mut summary = match &self.search {
            Some(search) => {
                let mut text = format::plural(shown, "result", "results");
                if matches!(search.listing.status, Status::Loading) {
                    text.push_str(&format!(" · searched {}", format::plural(search.scanned, "object", "objects")));
                } else if search.truncated {
                    text.push_str(" · showing the first matches, refine the search to see more");
                }
                text
            }
            None => format::plural(shown, "item", "items"),
        };
        if bytes > 0 {
            summary.push_str(&format!(" · {}", format::size(bytes)));
        }
        let partial = self.search.is_none() && self.folder.more.is_some();
        if self.search.is_none() && !self.needle.is_empty() {
            let loaded = if partial { " loaded, more not loaded" } else { "" };
            summary.push_str(&format!(" (of {}{loaded})", format::count(listing.entries.len() as u64)));
        } else if partial {
            summary.push_str(" · more not loaded");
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
                        let loading = matches!(search.listing.status, Status::Loading);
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
        if self.folder.more.is_some()
            && self.search.is_none()
            && self.needle.is_empty()
            && range.end + LOAD_AHEAD >= self.folder.view.len()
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
        let listing = self.listing();
        range
            .filter_map(|pos| listing.view.get(pos).map(|&ix| (pos, ix)))
            .map(|(_, ix)| {
                let entry = &listing.entries[ix as usize];
                let selected = self.selection.contains(ix);
                let is_cursor = self.selection.cursor() == Some(ix);
                let (icon, icon_color) = entry_icon(entry, &theme);
                let size_text: SharedString = if entry.is_folder() {
                    match self.folder_sizes.get(&entry.name) {
                        Some(FolderSize::Counting) => "Counting…".into(),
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
                    .on_drag(DraggedRows { tab: tab.clone(), entry: ix }, |rows, _, _, cx| {
                        let dragged = rows.tab.upgrade().map(|tab| {
                            let tab = tab.read(cx);
                            let (connection, bucket) = (&tab.location.connection_id, &tab.location.bucket);
                            (connection.clone(), bucket.clone(), tab.dragged_items(rows.entry))
                        });
                        let (label, folder) =
                            dragged.as_ref().map(|(_, _, items)| drag_label(items)).unwrap_or_default();
                        if let Some((connection, bucket, items)) = dragged {
                            drag_out::started(connection, bucket, items, cx);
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

    fn render_body(&mut self, cx: &mut Context<Self>) -> gpui_kit::AnyElement {
        let theme = cx.theme().clone();
        let listing = self.listing();
        let count = listing.view.len();
        let message = |icon: IconName, title: String, detail: Option<String>| {
            v_flex()
                .size_full()
                .items_center()
                .justify_center()
                .gap_2()
                .p_8()
                .text_color(theme.muted_foreground)
                .child(Icon::new(icon).large())
                .child(div().text_color(theme.foreground).child(title))
                .when_some(detail, |this, d| this.child(div().text_sm().text_center().max_w_96().child(d)))
        };
        if count == 0 {
            return match &listing.status {
                Status::Loading => v_flex()
                    .size_full()
                    .items_center()
                    .justify_center()
                    .gap_2()
                    .text_color(theme.muted_foreground)
                    .child(Spinner::new())
                    .child(if self.search.is_some() { "Searching…" } else { "Loading…" })
                    .into_any_element(),
                Status::Failed(error) => message(
                    IconName::CircleAlert,
                    "Couldn't open this folder".to_owned(),
                    Some(error.message().to_owned()),
                )
                .child(
                    h_flex()
                        .gap_2()
                        .child(Button::new("retry").label("Try again").on_click(dispatch(&self.focus, Refresh))),
                )
                .into_any_element(),
                Status::Ready if self.search.is_some() => message(
                    IconName::SearchX,
                    "No matches".to_owned(),
                    Some("Nothing below this folder has that in its name.".to_owned()),
                )
                .into_any_element(),
                Status::Ready if !self.needle.is_empty() && listing.more.is_some() => message(
                    IconName::SearchX,
                    format!(
                        "No matches in the first {}",
                        format::plural(listing.entries.len() as u64, "item", "items")
                    ),
                    Some("The rest of this folder isn't loaded, so the filter hasn't looked there.".to_owned()),
                )
                .child(
                    Button::new("load-all")
                        .label("Load all and filter")
                        .on_click(cx.listener(|this, _, _, cx| this.load_more(true, cx))),
                )
                .into_any_element(),
                Status::Ready if !self.needle.is_empty() => message(
                    IconName::SearchX,
                    "No matches in this folder".to_owned(),
                    Some("Press Enter in the filter field to search subfolders too.".to_owned()),
                )
                .into_any_element(),
                Status::Ready => message(
                    IconName::FolderOpen,
                    "This folder is empty".to_owned(),
                    Some("Drop files here, or use Upload.".to_owned()),
                )
                .into_any_element(),
            };
        }
        let failed_more = match &listing.status {
            Status::Failed(error) => Some(error.message().to_owned()),
            _ => None,
        };
        let partial =
            (self.search.is_none() && listing.more.is_some()).then(|| format::count(listing.entries.len() as u64));
        let filtering = !self.needle.is_empty();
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
            .when_some(failed_more, |this, error| {
                this.child(
                    div()
                        .px_3()
                        .py_1()
                        .text_xs()
                        .text_color(theme.danger)
                        .child(format!("The listing stopped early: {error}")),
                )
            })
            .when_some(partial, |this, loaded| {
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
                        .child(if filtering {
                            format!("Only the first {loaded} items are filtered. The rest isn't loaded.")
                        } else {
                            format!("The first {loaded} are listed. Scroll down for more.")
                        })
                        .child(
                            Button::new("load-all")
                                .xsmall()
                                .when(!filtering, |this| this.ghost())
                                .label(if filtering { "Load all and filter" } else { "Load all" })
                                .tooltip("List the whole folder, so sorting and the filter cover all of it")
                                .on_click(cx.listener(|this, _, _, cx| this.load_more(true, cx))),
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

/// The listing on show: search results while searching, else the folder.
fn active<'a>(folder: &'a Listing, search: &'a Option<Search>) -> &'a Listing {
    search.as_ref().map_or(folder, |s| &s.listing)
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
                            this.selection.clear();
                            cx.notify();
                        }
                        window.focus(&this.focus, cx);
                    }))
                    .drag_over::<ExternalPaths>(move |style, _, _, _| style.bg(theme.drop_target))
                    .on_drop(cx.listener(|this, paths: &ExternalPaths, window, cx| {
                        this.upload(paths.paths().to_vec(), window, cx);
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
