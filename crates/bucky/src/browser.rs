//! One tab: a folder of a bucket, its listing, selection and commands.

use std::collections::{HashMap, HashSet};
use std::ops::Range;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use bucky_core::error::{Error, ErrorKind};
use bucky_core::format;
use bucky_core::listing::{self, Entry, Needle, Sort, SortKey};
use bucky_core::selection::{Click, Selection};
use bucky_core::session::Session;
use bucky_core::transfers::{JobScope, RemoteItem};
use futures::channel::mpsc;
use futures::{SinkExt, StreamExt};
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

use crate::actions::*;
use crate::app_state::AppState;
use crate::transfers_ui::TransfersModel;
use crate::{dialogs, properties};

/// Rows being dragged to another folder: the row the drag started on, and
/// through it the selection, resolved when they are dropped.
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

/// Rows moved by Page Up / Page Down.
const PAGE_ROWS: isize = 20;
/// Search results stop growing here; refine the query to see more.
const SEARCH_LIMIT: usize = 20_000;

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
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
        match self.prefix.strip_suffix('/') {
            Some(p) => p.rsplit_once('/').map_or(p, |(_, last)| last),
            None => &self.bucket,
        }
    }

    pub fn s3_uri(&self) -> String {
        format!("s3://{}/{}", self.bucket, self.prefix)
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
}

impl Listing {
    fn new() -> Self {
        Self { entries: Vec::new(), view: Vec::new(), status: Status::Loading }
    }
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
    /// The location changed, or the title should be redrawn.
    Changed,
    OpenInNewTab(Location),
}

struct ListPage {
    entries: Vec<Entry>,
    scanned: u64,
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
                InputEvent::PressEnter { .. } => this.search_subfolders(window, cx),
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

    pub fn title(&self) -> String {
        self.location.title().to_owned()
    }

    // ----- Loading ---------------------------------------------------------------------------

    fn session(&self, cx: &mut Context<Self>) -> Task<Result<Arc<Session>, Error>> {
        let id = self.location.connection_id.clone();
        AppState::global(cx).update(cx, |app, cx| app.session(&id, cx))
    }

    /// List the current folder again, keeping the selection by name (or
    /// selecting the name set with [`Self::select_after_reload`]).
    pub fn reload(&mut self, cx: &mut Context<Self>) {
        let reveal = self.select_after_reload.take();
        let keep: HashSet<Box<str>> = match &reveal {
            Some(name) => HashSet::from([name.clone()]),
            None => self
                .selection
                .rows()
                .filter_map(|ix| self.folder.entries.get(ix as usize))
                .map(|e| e.name.clone())
                .collect(),
        };
        self.folder = Listing::new();
        self.search = None;
        self.selection.clear();
        self.folder_sizes.clear();
        let session = self.session(cx);
        let (bucket, prefix) = (self.location.bucket.clone(), self.location.prefix.clone());
        self._load = Some(cx.spawn(async move |this, cx| {
            let mut pages = match session.await {
                Ok(session) => list_pages(session, bucket, prefix, false, None),
                Err(error) => {
                    let _ = this.update(cx, |this, cx| this.listing_failed(false, error, cx));
                    return;
                }
            };
            while let Some(page) = pages.next().await {
                let ok = this.update(cx, |this, cx| match page {
                    Ok(page) => this.append(false, page, &keep, cx),
                    Err(error) => this.listing_failed(false, error, cx),
                });
                if ok.is_err() {
                    return;
                }
            }
            let _ = this.update(cx, |this, cx| {
                if matches!(this.folder.status, Status::Loading) {
                    this.folder.status = Status::Ready;
                }
                if reveal.is_some()
                    && let Some(pos) = this.selection.cursor().and_then(|c| this.position_of(c))
                {
                    this.scroll.scroll_to_item(pos, ScrollStrategy::Nearest);
                }
                cx.notify();
            });
        }));
        cx.notify();
    }

    fn append(&mut self, search: bool, page: ListPage, keep: &HashSet<Box<str>>, cx: &mut Context<Self>) {
        let sort = self.sort;
        let needle_matches = |e: &Entry| search || self.needle.matches(&e.name);
        let listing = match (search, self.search.as_mut()) {
            (true, Some(s)) => {
                s.scanned = page.scanned;
                if s.listing.entries.len() + page.entries.len() > SEARCH_LIMIT {
                    s.truncated = true;
                }
                &mut s.listing
            }
            (true, None) => return,
            (false, _) => &mut self.folder,
        };
        let room = if search { SEARCH_LIMIT.saturating_sub(listing.entries.len()) } else { usize::MAX };
        let start = listing.entries.len() as u32;
        let mut added = Vec::new();
        for (offset, entry) in page.entries.into_iter().take(room).enumerate() {
            let ix = start + offset as u32;
            if keep.contains(&entry.name) {
                self.selection.restore(ix);
            }
            if needle_matches(&entry) {
                added.push(ix);
            }
            listing.entries.push(entry);
        }
        listing::merge_sorted(&listing.entries, &mut listing.view, added, sort);
        cx.notify();
    }

    fn listing_failed(&mut self, search: bool, error: Error, cx: &mut Context<Self>) {
        let listing = if search {
            match self.search.as_mut() {
                Some(s) => &mut s.listing,
                None => return,
            }
        } else {
            &mut self.folder
        };
        listing.status = Status::Failed(error);
        cx.notify();
    }

    fn listing(&self) -> &Listing {
        self.search.as_ref().map_or(&self.folder, |s| &s.listing)
    }

    /// The prefix names in the active listing are relative to.
    fn base_prefix(&self) -> &str {
        &self.location.prefix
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
        self.scroll.scroll_to_item(0, ScrollStrategy::Top);
        self.reload(cx);
        cx.emit(TabEvent::Changed);
    }

    fn open_folder(&mut self, name: &str, window: &mut Window, cx: &mut Context<Self>) {
        let mut location = self.location.clone();
        location.prefix = format!("{}{}", self.base_prefix(), name);
        self.navigate(location, window, cx);
        window.focus(&self.focus, cx);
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
        let mut location = self.location.clone();
        location.prefix = listing::parent_prefix(&self.location.prefix).to_owned();
        self.navigate(location, window, cx);
    }

    fn refresh(&mut self, _: &Refresh, _: &mut Window, cx: &mut Context<Self>) {
        self.reload(cx);
    }

    // ----- Filter and search -----------------------------------------------------------------

    fn set_filter(&mut self, text: &str, cx: &mut Context<Self>) {
        if self.search.as_ref().is_some_and(|s| s.query != text.trim()) {
            self.search = None;
            self.selection.clear();
        }
        self.needle = Needle::new(text);
        let mut view = listing::filter_indices(&self.folder.entries, text);
        listing::sort_indices(&self.folder.entries, &mut view, self.sort);
        self.folder.view = view;
        self.scroll.scroll_to_item(0, ScrollStrategy::Top);
        cx.notify();
    }

    /// Look for the filter text in every folder below this one.
    fn search_subfolders(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let query = self.filter.read(cx).value().trim().to_owned();
        if query.is_empty() {
            return;
        }
        let session = self.session(cx);
        let (bucket, prefix) = (self.location.bucket.clone(), self.location.prefix.clone());
        let needle_text = query.clone();
        let task = cx.spawn(async move |this, cx| {
            let mut pages = match session.await {
                Ok(session) => list_pages(session, bucket, prefix, true, Some(needle_text)),
                Err(error) => {
                    let _ = this.update(cx, |this, cx| this.listing_failed(true, error, cx));
                    return;
                }
            };
            let none = HashSet::new();
            while let Some(page) = pages.next().await {
                let keep_going = this.update(cx, |this, cx| {
                    match page {
                        Ok(page) => this.append(true, page, &none, cx),
                        Err(error) => this.listing_failed(true, error, cx),
                    }
                    this.search.as_ref().is_some_and(|s| !s.truncated)
                });
                if !matches!(keep_going, Ok(true)) {
                    break;
                }
            }
            let _ = this.update(cx, |this, cx| {
                if let Some(search) = this.search.as_mut() {
                    if matches!(search.listing.status, Status::Loading) {
                        search.listing.status = Status::Ready;
                    }
                    cx.notify();
                }
            });
        });
        self.search = Some(Search { query, listing: Listing::new(), scanned: 0, truncated: false, _task: task });
        self.selection.clear();
        self.scroll.scroll_to_item(0, ScrollStrategy::Top);
        window.focus(&self.focus, cx);
        cx.notify();
    }

    fn clear_search(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.filter.update(cx, |f, cx| f.set_value("", window, cx));
        self.search = None;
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

    fn selected_items(&self) -> Vec<RemoteItem> {
        let base = self.base_prefix();
        self.selected_entries().into_iter().map(|e| RemoteItem { key: e.key(base), size: e.size }).collect()
    }

    /// What a drag starting on `entry` carries: the selection when the row is
    /// part of it, else just that row.
    fn dragged_items(&self, entry: u32) -> Vec<RemoteItem> {
        if self.selection.contains(entry) {
            return self.selected_items();
        }
        self.listing()
            .entries
            .get(entry as usize)
            .map(|e| vec![RemoteItem { key: e.key(self.base_prefix()), size: e.size }])
            .unwrap_or_default()
    }

    fn drag_label(&self, entry: u32) -> (SharedString, bool) {
        let items = self.dragged_items(entry);
        match items.as_slice() {
            [one] => (listing::key_name(&one.key).trim_end_matches('/').to_owned().into(), one.is_folder()),
            many => (format!("{} items", format::count(many.len() as u64)).into(), false),
        }
    }

    /// Move dragged rows into the folder `dest` (`""` for the bucket's top level).
    fn drop_rows(&mut self, rows: &DraggedRows, dest: String, window: &mut Window, cx: &mut Context<Self>) {
        // A drag can start under an open dialog, whose rows still take the press.
        if rows.tab.entity_id() != cx.entity_id() || window.has_active_dialog(cx) {
            return;
        }
        // Leave out what is already there, and folders dropped on themselves or inside themselves.
        let items: Vec<RemoteItem> = self
            .dragged_items(rows.entry)
            .into_iter()
            .filter(|item| listing::parent_prefix(&item.key) != dest)
            .filter(|item| !(item.is_folder() && dest.starts_with(&item.key)))
            .collect();
        if items.is_empty() {
            return;
        }
        let mut scope = self.scope(Some(dest.clone()));
        for item in &items {
            let parent = listing::parent_prefix(&item.key).to_owned();
            if !scope.prefixes.contains(&parent) {
                scope.prefixes.push(parent);
            }
        }
        self.selection.clear();
        cx.notify();
        let session = self.session(cx);
        let bucket = self.location.bucket.clone();
        cx.spawn_in(window, async move |_, cx| {
            let result = session.await;
            cx.update(|window, cx| match result {
                Ok(session) => {
                    TransfersModel::global(cx)
                        .update(cx, |m, cx| m.start(|t| t.move_items(session, scope, bucket, items, dest), cx));
                }
                Err(error) => dialogs::notify_error(window, cx, &error),
            })
            .ok();
        })
        .detach();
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
        let view = &self.search.as_ref().map_or(&self.folder, |s| &s.listing).view;
        self.selection.click(entry, click, view);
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
        let view = &self.search.as_ref().map_or(&self.folder, |s| &s.listing).view;
        if let Some(position) = self.selection.step(delta, extend, view) {
            self.scroll.scroll_to_item(position, ScrollStrategy::Nearest);
            cx.notify();
        }
    }

    /// What the selection holds, for menus: (files, folders).
    fn selection_counts(&self) -> (usize, usize) {
        self.selected_entries()
            .iter()
            .fold((0, 0), |(files, folders), e| if e.is_folder() { (files, folders + 1) } else { (files + 1, folders) })
    }

    fn select_all(&mut self, _: &SelectAll, _: &mut Window, cx: &mut Context<Self>) {
        let view = &self.search.as_ref().map_or(&self.folder, |s| &s.listing).view;
        self.selection.select_all(view);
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
            if self.search.is_some() {
                // A folder found by search: browse to it.
                let mut location = self.location.clone();
                location.prefix = e.key(self.base_prefix());
                self.navigate(location, window, cx);
            } else {
                self.open_folder(&e.name, window, cx);
            }
            return;
        }
        let item = RemoteItem { key: e.key(self.base_prefix()), size: e.size };
        self.run_job(window, cx, move |transfers, session, scope, bucket, paths| {
            transfers.open(session, scope, bucket, item, paths.open_cache_dir())
        });
    }

    fn open_selected(&mut self, _: &Open, window: &mut Window, cx: &mut Context<Self>) {
        let entries: Vec<u32> = self.selection.in_view(&self.listing().view).collect();
        match entries.as_slice() {
            [] => {}
            [one] => self.open_entry(*one, window, cx),
            many => {
                // Several: open folders in new tabs, files with their apps.
                for &entry in many {
                    let e = self.listing().entries[entry as usize].clone();
                    if e.is_folder() {
                        let mut location = self.location.clone();
                        location.prefix = e.key(self.base_prefix());
                        cx.emit(TabEvent::OpenInNewTab(location));
                    } else {
                        self.open_entry(entry, window, cx);
                    }
                }
            }
        }
    }

    fn open_in_new_tab(&mut self, _: &OpenInNewTab, _: &mut Window, cx: &mut Context<Self>) {
        let folders: Vec<String> =
            self.selected_entries().into_iter().filter(|e| e.is_folder()).map(|e| e.key(self.base_prefix())).collect();
        for prefix in folders {
            let mut location = self.location.clone();
            location.prefix = prefix;
            cx.emit(TabEvent::OpenInNewTab(location));
        }
    }

    // ----- Commands --------------------------------------------------------------------------

    fn scope(&self, extra_prefix: Option<String>) -> JobScope {
        let mut prefixes = vec![self.location.prefix.clone()];
        prefixes.extend(extra_prefix);
        JobScope { connection_id: self.location.connection_id.clone(), bucket: self.location.bucket.clone(), prefixes }
    }

    /// Start a transfer job once the session is ready; errors are shown.
    fn run_job(
        &mut self,
        window: &mut Window,
        cx: &mut Context<Self>,
        start: impl FnOnce(
            &Arc<bucky_core::transfers::Transfers>,
            Arc<Session>,
            JobScope,
            String,
            &bucky_core::paths::AppPaths,
        ) -> bucky_core::transfers::JobId
        + 'static,
    ) {
        let session = self.session(cx);
        let scope = self.scope(None);
        let bucket = self.location.bucket.clone();
        cx.spawn_in(window, async move |_, cx| {
            let result = session.await;
            cx.update(|window, cx| match result {
                Ok(session) => {
                    let paths = AppState::global(cx).read(cx).paths.clone();
                    TransfersModel::global(cx)
                        .update(cx, |model, cx| model.start(|t| start(t, session, scope, bucket, &paths), cx));
                }
                Err(error) => dialogs::notify_error(window, cx, &error),
            })
            .ok();
        })
        .detach();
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
        self.run_job(window, cx, move |t, session, scope, bucket, _| t.download(session, scope, bucket, items, dest));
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
                this.run_job(window, cx, move |t, session, scope, bucket, _| {
                    t.download(session, scope, bucket, items, dest)
                });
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
        let existing: HashSet<&str> = self.folder.entries.iter().map(|e| e.display_name()).collect();
        let clashes: Vec<String> = paths
            .iter()
            .filter_map(|p| p.file_name().map(|n| n.to_string_lossy().into_owned()))
            .filter(|name| existing.contains(name.as_str()))
            .collect();
        if clashes.is_empty() {
            self.start_upload(paths, window, cx);
            return;
        }
        let this = cx.entity().downgrade();
        dialogs::confirm_replace(
            clashes,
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
        self.run_job(window, cx, move |t, session, scope, bucket, _| t.upload(session, scope, bucket, prefix, paths));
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
        let session = self.session(cx);
        let bucket = self.location.bucket.clone();
        let key = format!("{}{}/", self.location.prefix, name.trim_end_matches('/'));
        let select = format!("{}/", name.split('/').next().unwrap_or(&name));
        cx.spawn_in(window, async move |this, cx| {
            let result = match session.await {
                Ok(session) => bucky_core::spawn(async move { session.create_folder(&bucket, &key).await })
                    .await
                    .unwrap_or_else(|e| Err(Error::new(ErrorKind::Service, e.to_string()))),
                Err(error) => Err(error),
            };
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
        let from = RemoteItem { key: entry.key(self.base_prefix()), size: entry.size };
        // The new name is relative to the folder the entry is in.
        let parent = listing::parent_prefix(&from.key).to_owned();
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
                let suffix = if is_folder { "/" } else { "" };
                let to_key = format!("{parent}{}{suffix}", name.trim_end_matches('/'));
                if to_key == from.key {
                    return;
                }
                let from = from.clone();
                let target_parent = listing::parent_prefix(&to_key).to_owned();
                let _ = this.update(cx, |this, cx| {
                    // Same folder: select the new name when the listing refreshes.
                    if target_parent == parent {
                        this.select_after_reload = Some(listing::key_name(&to_key).into());
                    }
                    let mut scope = this.scope(Some(target_parent));
                    scope.prefixes.push(parent.clone());
                    let session = this.session(cx);
                    let bucket = this.location.bucket.clone();
                    cx.spawn_in(window, async move |_, cx| {
                        let result = session.await;
                        cx.update(|window, cx| match result {
                            Ok(session) => {
                                TransfersModel::global(cx).update(cx, |m, cx| {
                                    m.start(|t| t.rename(session, scope, bucket, from, to_key), cx)
                                });
                            }
                            Err(error) => dialogs::notify_error(window, cx, &error),
                        })
                        .ok();
                    })
                    .detach();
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
        let (_, folders) = self.selection_counts();
        let this = cx.entity().downgrade();
        dialogs::confirm_delete(
            names,
            folders > 0,
            move |window, cx| {
                let items = items.clone();
                let _ = this.update(cx, |this, cx| {
                    this.selection.clear();
                    this.run_job(window, cx, move |t, session, scope, bucket, _| {
                        t.delete(session, scope, bucket, items)
                    });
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
        let key = entry.key(self.base_prefix());
        let entry = (*entry).clone();
        let session = self.session(cx);
        let this = cx.entity().downgrade();
        let on_saved = move |cx: &mut App| {
            let _ = this.update(cx, |this, cx| this.reload(cx));
        };
        properties::show(self.location.clone(), key, entry, session, on_saved, window, cx);
    }

    fn calculate_size(&mut self, _: &CalculateSize, window: &mut Window, cx: &mut Context<Self>) {
        let mut folders: Vec<Entry> = self.selected_entries().into_iter().filter(|e| e.is_folder()).cloned().collect();
        if folders.is_empty() {
            // Nothing selected: size every folder shown.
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
        let session = self.session(cx);
        let base = self.base_prefix().to_owned();
        let bucket = self.location.bucket.clone();
        let location = self.location.clone();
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
            let (tx, mut rx) = mpsc::unbounded();
            bucky_core::spawn(async move {
                let gate = Arc::new(tokio::sync::Semaphore::new(4));
                let mut tasks = tokio::task::JoinSet::new();
                for folder in folders {
                    let (session, bucket, tx, gate) = (session.clone(), bucket.clone(), tx.clone(), gate.clone());
                    let prefix = folder.key(&base);
                    tasks.spawn(async move {
                        let _permit = gate.acquire_owned().await;
                        let result = session.usage(&bucket, &prefix).await;
                        let _ = tx.unbounded_send((folder.name, result));
                    });
                }
                while tasks.join_next().await.is_some() {}
            });
            while let Some((name, result)) = rx.next().await {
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
        let bucket = &self.location.bucket;
        let base = self.base_prefix();
        let mut uris: Vec<String> =
            self.selected_entries().iter().map(|e| format!("s3://{bucket}/{}", e.key(base))).collect();
        if uris.is_empty() {
            uris.push(self.location.s3_uri());
        }
        cx.write_to_clipboard(ClipboardItem::new_string(uris.join("\n")));
    }

    fn copy_link(&mut self, expires: Duration, label: &'static str, window: &mut Window, cx: &mut Context<Self>) {
        let selection = self.selected_entries();
        let [entry] = selection.as_slice() else {
            return;
        };
        if entry.is_folder() {
            return;
        }
        let key = entry.key(self.base_prefix());
        let bucket = self.location.bucket.clone();
        let session = self.session(cx);
        cx.spawn_in(window, async move |_, cx| {
            let result = match session.await {
                Ok(session) => bucky_core::spawn(async move { session.presign(&bucket, &key, expires).await })
                    .await
                    .unwrap_or_else(|e| Err(Error::new(ErrorKind::Service, e.to_string()))),
                Err(error) => Err(error),
            };
            cx.update(|window, cx| match result {
                Ok(url) => {
                    cx.write_to_clipboard(ClipboardItem::new_string(url));
                    window.push_notification(format!("Link copied. It works for {label}."), cx);
                }
                Err(error) => dialogs::notify_error(window, cx, &error),
            })
            .ok();
        })
        .detach();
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
        if self.search.is_none() && !self.needle.is_empty() {
            summary.push_str(&format!(" (of {})", format::count(listing.entries.len() as u64)));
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
        let (files, folders) = self.selection_counts();
        let has_selection = files + folders > 0;
        let single = files + folders == 1;
        let single_file = files == 1 && folders == 0;
        let focus = self.focus.clone();

        // The bucket, then each folder down to this one. Each crumb takes
        // dropped rows, which move there.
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
                    .on_click(cx.listener(|this, _, window, cx| this.go_back(&GoBack, window, cx))),
            )
            .child(
                Button::new("forward")
                    .ghost()
                    .small()
                    .icon(IconName::ArrowRight)
                    .tooltip("Forward")
                    .disabled(self.forward.is_empty())
                    .on_click(cx.listener(|this, _, window, cx| this.go_forward(&GoForward, window, cx))),
            )
            .child(
                Button::new("up")
                    .ghost()
                    .small()
                    .icon(IconName::ArrowUp)
                    .tooltip("Parent folder")
                    .disabled(self.location.prefix.is_empty() && self.search.is_none())
                    .on_click(cx.listener(|this, _, window, cx| this.go_up(&GoUp, window, cx))),
            )
            .child(
                Button::new("refresh")
                    .ghost()
                    .small()
                    .icon(IconName::RefreshCw)
                    .tooltip("Refresh")
                    .on_click(cx.listener(|this, _, _, cx| this.reload(cx))),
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
                move |menu, _, _| {
                    menu.action_context(focus.clone())
                        .menu_with_icon_and_disabled(
                            "Copy link, 1 hour",
                            IconName::Link,
                            Box::new(CopyLinkHour),
                            !single_file,
                        )
                        .menu_with_disabled("Copy link, 1 day", Box::new(CopyLinkDay), !single_file)
                        .menu_with_disabled("Copy link, 7 days", Box::new(CopyLinkWeek), !single_file)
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
                            .on_click(cx.listener(|this, _, window, cx| this.new_folder(&NewFolder, window, cx))),
                    )
                    .child(div().w_px().h_5().mx_1().bg(theme.border))
                    .child(
                        Button::new("download")
                            .ghost()
                            .small()
                            .icon(IconName::Download)
                            .label("Download")
                            .disabled(!has_selection)
                            .on_click(cx.listener(|this, _, window, cx| this.download(&Download, window, cx))),
                    )
                    .child(
                        Button::new("rename")
                            .ghost()
                            .small()
                            .icon(IconName::Pencil)
                            .label("Rename")
                            .disabled(!single)
                            .on_click(cx.listener(|this, _, window, cx| this.rename(&Rename, window, cx))),
                    )
                    .child(
                        Button::new("delete")
                            .ghost()
                            .small()
                            .icon(IconName::Trash)
                            .label("Delete")
                            .disabled(!has_selection)
                            .on_click(cx.listener(|this, _, window, cx| this.delete(&Delete, window, cx))),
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
                                .on_click(cx.listener(|this, _, window, cx| this.search_subfolders(window, cx))),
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
        let theme = cx.theme().clone();
        let in_search = self.search.is_some();
        let focus = self.focus.clone();
        let list_focused = self.focus.is_focused(window);
        let tab = cx.entity().downgrade();
        let base = self.base_prefix().to_owned();
        let base = base.as_str();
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
                let size_tooltip = match self.folder_sizes.get(&entry.name) {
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
                        let (label, folder) =
                            rows.tab.upgrade().map(|t| t.read(cx).drag_label(rows.entry)).unwrap_or_default();
                        cx.new(|_| DragPreview { label, folder })
                    })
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
                            let counts = tab.upgrade().map_or((0, 0), |t| t.read(cx).selection_counts());
                            row_menu(menu, focus.clone(), counts)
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
                .child(h_flex().gap_2().child(
                    Button::new("retry").label("Try again").on_click(cx.listener(|this, _, _, cx| this.reload(cx))),
                ))
                .into_any_element(),
                Status::Ready if self.search.is_some() => message(
                    IconName::SearchX,
                    "No matches".to_owned(),
                    Some("Nothing below this folder has that in its name.".to_owned()),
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
            .into_any_element()
    }
}

/// The commands for the rows under the pointer, fitted to the selection.
fn row_menu(menu: PopupMenu, focus: FocusHandle, (files, folders): (usize, usize)) -> PopupMenu {
    let single_file = files == 1 && folders == 0;
    let single = files + folders == 1;
    menu.action_context(focus)
        .when(single || folders > 0, |m| m.menu_with_icon("Open", IconName::ExternalLink, Box::new(Open)))
        .when(folders > 0, |m| m.menu("Open in new tab", Box::new(OpenInNewTab)))
        .separator()
        .menu_with_icon("Download", IconName::Download, Box::new(Download))
        .menu_with_icon("Download to…", IconName::FolderDown, Box::new(DownloadTo))
        .separator()
        .when(single_file, |m| {
            m.menu_with_icon("Copy link, 1 hour", IconName::Link, Box::new(CopyLinkHour))
                .menu("Copy link, 7 days", Box::new(CopyLinkWeek))
        })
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

/// Stream listing pages from the I/O runtime. With `needle`, only names
/// containing it are sent (search); `scanned` counts every object seen.
fn list_pages(
    session: Arc<Session>,
    bucket: String,
    prefix: String,
    recursive: bool,
    needle: Option<String>,
) -> mpsc::Receiver<Result<ListPage, Error>> {
    let (mut tx, rx) = mpsc::channel(2);
    bucky_core::spawn(async move {
        let needle = needle.map(|n| Needle::new(&n));
        let mut token = None;
        let mut scanned = 0u64;
        loop {
            let page = match session.list_page(&bucket, &prefix, recursive, token.take()).await {
                Ok(page) => page,
                Err(error) => {
                    let _ = tx.send(Err(error)).await;
                    return;
                }
            };
            scanned += page.entries.len() as u64;
            let entries = match &needle {
                Some(needle) => page.entries.into_iter().filter(|e| needle.matches(e.base_name())).collect(),
                None => page.entries,
            };
            if tx.send(Ok(ListPage { entries, scanned })).await.is_err() {
                return;
            }
            match page.next {
                Some(next) => token = Some(next),
                None => return,
            }
        }
    });
    rx
}

impl BrowserTab {
    /// Run a command forwarded from outside the tab (the sidebar had focus).
    pub fn perform(&mut self, action: &dyn gpui_kit::Action, window: &mut Window, cx: &mut Context<Self>) {
        let any = action.as_any();
        if any.is::<FocusFilter>() {
            self.focus_filter(&FocusFilter, window, cx);
        } else if any.is::<Refresh>() {
            self.reload(cx);
        } else if any.is::<GoBack>() {
            self.go_back(&GoBack, window, cx);
        } else if any.is::<GoForward>() {
            self.go_forward(&GoForward, window, cx);
        } else if any.is::<GoUp>() {
            self.go_up(&GoUp, window, cx);
        } else if any.is::<UploadFiles>() {
            self.upload_files(&UploadFiles, window, cx);
        } else if any.is::<NewFolder>() {
            self.new_folder(&NewFolder, window, cx);
        }
    }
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
            .on_action(cx.listener(|this, _: &CopyLinkHour, window, cx| {
                this.copy_link(Duration::from_secs(3600), "1 hour", window, cx)
            }))
            .on_action(cx.listener(|this, _: &CopyLinkDay, window, cx| {
                this.copy_link(Duration::from_secs(86_400), "1 day", window, cx)
            }))
            .on_action(cx.listener(|this, _: &CopyLinkWeek, window, cx| {
                this.copy_link(Duration::from_secs(7 * 86_400), "7 days", window, cx)
            }))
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
