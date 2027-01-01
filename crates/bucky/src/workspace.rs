//! The window: sidebar, tabs, the active tab, transfers and the status bar.

use std::path::{Path, PathBuf};
use std::time::Duration;

use bucky_core::format;
use bucky_core::tabs::{SidebarConnection, TabStrip};
use bucky_core::transfers::{JobKind, JobSnapshot, JobStatus};
use futures::StreamExt;
use gpui_kit::assets::IconName;
use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::component::notification::Notification;
use gpui_kit::component::tab::{Tab, TabBar};
use gpui_kit::component::{ActiveTheme, Icon, Sizable, StyledExt, Theme, WindowExt, h_flex, v_flex};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, AppContext, Context, Div, Entity, FocusHandle, Focusable, InteractiveElement, IntoElement, MouseButton,
    NavigationDirection, ParentElement, Render, SharedString, Styled, Subscription, Task, Window, div,
};
use serde::{Deserialize, Serialize};

use crate::actions::*;
use crate::app_state::{AppEvent, AppState};
use crate::browser::{BrowserTab, Location, TabEvent};
use crate::transfers_ui::{TransfersEvent, TransfersIndicator, TransfersModel, TransfersPanel};
use crate::{connection_dialog, dialogs, drag_out, sidebar, theme};

/// What is restored on the next start.
#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(default)]
struct SavedSession {
    tabs: Vec<Location>,
    active: usize,
    hide_sidebar: bool,
    show_transfers: bool,
}

pub struct Workspace {
    tabs: TabStrip<Entity<BrowserTab>>,
    show_sidebar: bool,
    show_transfers: bool,
    panel: Entity<TransfersPanel>,
    indicator: Entity<TransfersIndicator>,
    focus: FocusHandle,
    save_task: Option<Task<()>>,
    sidebar: SidebarConnection,
    _subscriptions: Vec<Subscription>,
}

impl Focusable for Workspace {
    fn focus_handle(&self, _: &App) -> FocusHandle {
        self.focus.clone()
    }
}

impl Workspace {
    pub fn new(window: &mut Window, cx: &mut Context<Self>) -> Self {
        let app = AppState::global(cx);
        let transfers = TransfersModel::global(cx);
        let subscriptions = vec![
            cx.subscribe_in(&transfers, window, |this, _, event: &TransfersEvent, window, cx| match event {
                TransfersEvent::Finished(snapshot) => this.job_finished(snapshot, window, cx),
            }),
            cx.subscribe_in(&app, window, |this, _, event: &AppEvent, window, cx| this.app_event(event, window, cx)),
            cx.observe(&app, |_, _, cx| cx.notify()),
            cx.observe_window_appearance(window, |_, window, cx| theme::apply(Some(window), cx)),
            // A closed dialog or removed row can leave nothing focused, and then
            // no window-wide command would reach the workspace.
            cx.on_focus_lost(window, |this, window, cx| this.focus_front(window, cx)),
            // The debounced save dies with the window; write what it would have.
            cx.on_release(|this, cx| {
                if AppState::global(cx).read(cx).started_without_settings {
                    return;
                }
                let (path, session) = this.session_snapshot(cx);
                if let Err(error) = write_session(&path, &session) {
                    eprintln!("bucky: could not save the window session: {error}");
                }
            }),
        ];
        let mut workspace = Self {
            tabs: TabStrip::new(Vec::new(), 0),
            show_sidebar: true,
            show_transfers: false,
            panel: cx.new(TransfersPanel::new),
            indicator: cx.new(TransfersIndicator::new),
            focus: cx.focus_handle(),
            save_task: None,
            sidebar: SidebarConnection::Following { front: None },
            _subscriptions: subscriptions,
        };
        workspace.restore(window, cx);
        if let Some(mut notices) = app.update(cx, |app, _| app.settings_notices.take()) {
            // In a task, because the window can't show any until this view is in it.
            cx.spawn_in(window, async move |_, cx| {
                struct SettingsNotice;
                while let Some(notice) = notices.next().await {
                    let shown = cx.update(|window, cx| match notice {
                        Some(notice) => {
                            let note = Notification::info(notice).id::<SettingsNotice>().autohide(false);
                            window.push_notification(note, cx);
                        }
                        None => window.remove_notification::<SettingsNotice>(cx),
                    });
                    if shown.is_err() {
                        break;
                    }
                }
            })
            .detach();
        }
        workspace
    }

    fn restore(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let app = AppState::global(cx);
        let path = app.read(cx).paths.session_file();
        let saved: SavedSession = bucky_core::paths::read_optional(&path)
            .ok()
            .flatten()
            .and_then(|text| serde_json::from_str(&text).ok())
            .unwrap_or_default();
        let known: Vec<String> = app.read(cx).config.connections.iter().map(|c| c.id.clone()).collect();
        let mut tabs = TabStrip::new(saved.tabs, saved.active);
        tabs.close_where(|location| !known.contains(&location.connection_id));
        self.tabs = tabs.map(|location| self.make_tab(location, window, cx));
        self.show_sidebar = !saved.hide_sidebar;
        self.show_transfers = saved.show_transfers;
        self.focus_front(window, cx);
        self.sidebar.tabs_changed(self.front_connection(cx));
        self.update_title(window, cx);
    }

    fn session_snapshot(&self, cx: &App) -> (PathBuf, SavedSession) {
        let session = SavedSession {
            tabs: self.tabs.iter().map(|t| t.read(cx).location().clone()).collect(),
            active: self.tabs.front_index(),
            hide_sidebar: !self.show_sidebar,
            show_transfers: self.show_transfers,
        };
        (AppState::global(cx).read(cx).paths.session_file(), session)
    }

    fn save_session(&mut self, cx: &mut Context<Self>) {
        if AppState::global(cx).read(cx).started_without_settings {
            return;
        }
        // Coalesce bursts of changes into one write.
        self.save_task = Some(cx.spawn(async move |this, cx| {
            cx.background_executor().timer(Duration::from_millis(400)).await;
            let Ok((path, session)) = this.update(cx, |this, cx| this.session_snapshot(cx)) else { return };
            let written = cx.background_spawn(async move { write_session(&path, &session) });
            if let Err(error) = written.await {
                eprintln!("bucky: could not save the window session: {error}");
            }
        }));
    }

    fn make_tab(&mut self, location: Location, window: &mut Window, cx: &mut Context<Self>) -> Entity<BrowserTab> {
        let tab = cx.new(|cx| BrowserTab::new(location, window, cx));
        let subscription = cx.subscribe_in(&tab, window, |this, tab, event: &TabEvent, window, cx| match event {
            TabEvent::Changed => {
                if let Some(connection) = this.front_connection(cx) {
                    this.sidebar.front_moved(connection);
                }
                this.update_title(window, cx);
                this.save_session(cx);
            }
            TabEvent::OpenInNewTab(location) => {
                let new = this.make_tab(location.clone(), window, cx);
                this.tabs.open_beside(tab, new);
                this.front_changed(window, cx);
            }
        });
        let observe = cx.observe(&tab, |_, _, cx| cx.notify());
        self._subscriptions.push(subscription);
        self._subscriptions.push(observe);
        tab
    }

    pub fn active_location(&self, cx: &App) -> Option<Location> {
        self.tabs.front().map(|t| t.read(cx).location().clone())
    }

    fn front_connection(&self, cx: &App) -> Option<String> {
        self.tabs.front().map(|t| t.read(cx).location().connection_id.clone())
    }

    /// The connection the sidebar lists.
    pub fn sidebar_connection(&self, _: &App) -> Option<String> {
        self.sidebar.shown().map(str::to_owned)
    }

    pub fn pick_connection(&mut self, id: String, cx: &mut Context<Self>) {
        self.sidebar.pick(id);
        cx.notify();
    }

    /// Show `location` in the active tab, or in a new tab.
    pub fn open_location(&mut self, location: Location, new_tab: bool, window: &mut Window, cx: &mut Context<Self>) {
        match self.tabs.front().cloned() {
            Some(tab) if !new_tab => {
                tab.update(cx, |tab, cx| tab.navigate(location, window, cx));
                self.focus_front(window, cx);
            }
            _ => {
                let tab = self.make_tab(location, window, cx);
                self.tabs.open(tab);
                self.front_changed(window, cx);
            }
        }
    }

    /// After opening, closing or switching tabs: bring the window in line with
    /// the tab now in front.
    fn front_changed(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.sidebar.tabs_changed(self.front_connection(cx));
        self.show_front(window, cx);
    }

    /// [`Self::front_changed`] for everything but the sidebar.
    fn show_front(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        // A tab being dragged is known by its place, which may be another tab's now.
        cx.stop_active_drag(window);
        self.focus_front(window, cx);
        self.update_title(window, cx);
        self.save_session(cx);
        cx.notify();
    }

    /// Focus the tab in front or, without tabs, the window itself, so that
    /// window-wide commands always have a place to start from.
    fn focus_front(&self, window: &mut Window, cx: &mut Context<Self>) {
        let focus = match self.tabs.front() {
            Some(tab) => tab.read(cx).focus_handle(cx),
            None => self.focus.clone(),
        };
        window.focus(&focus, cx);
    }

    fn close_tab_at(&mut self, ix: usize, window: &mut Window, cx: &mut Context<Self>) {
        if self.tabs.close(ix) {
            self.front_changed(window, cx);
        }
    }

    fn update_title(&self, window: &mut Window, cx: &App) {
        let title = match self.active_location(cx) {
            Some(l) if l.prefix.is_empty() => format!("{} — Bucky", l.bucket),
            Some(l) => format!("{}/{} — Bucky", l.bucket, l.prefix.trim_end_matches('/')),
            None => "Bucky".to_owned(),
        };
        window.set_window_title(&title);
    }

    fn app_event(&mut self, event: &AppEvent, window: &mut Window, cx: &mut Context<Self>) {
        match event {
            AppEvent::ConnectionChanged(id) => {
                for tab in self.tabs.iter() {
                    if tab.read(cx).location().connection_id == *id {
                        tab.update(cx, |tab, cx| tab.reload(cx));
                    }
                }
            }
            AppEvent::ConnectionRemoved(id) => {
                self.sidebar.remove(id);
                if self.tabs.close_where(|tab| tab.read(cx).location().connection_id == *id) {
                    self.front_changed(window, cx);
                }
            }
        }
    }

    fn job_finished(&mut self, job: &JobSnapshot, window: &mut Window, cx: &mut Context<Self>) {
        if job.kind == JobKind::DragOut {
            drag_out::finished(job, window, cx);
        }
        match (&job.status, job.kind) {
            (JobStatus::Done, JobKind::DeleteBucket) => {
                let (id, bucket) = (job.scope.connection_id.clone(), job.scope.bucket.clone());
                let closed = self.tabs.close_where(|tab| {
                    let location = tab.read(cx).location();
                    location.connection_id == id && location.bucket == bucket
                });
                if closed {
                    self.sidebar.keep_shown(self.front_connection(cx));
                    self.show_front(window, cx);
                }
                AppState::global(cx).update(cx, |app, cx| app.bucket_deleted(&id, &bucket, cx));
            }
            (JobStatus::Done, JobKind::Open) => {
                if let Some(path) = &job.output_path {
                    cx.open_with_system(path);
                }
            }
            (JobStatus::Done, JobKind::Download) => {
                if let Some(path) = job.output_path.clone() {
                    notify_saved(path, job.items_done, window, cx);
                }
            }
            (JobStatus::Failed(message), _) => {
                window.push_notification(Notification::error(message.clone()).title(job.title.clone()), cx);
            }
            (JobStatus::Partial, _) => {
                window.push_notification(
                    Notification::warning(format!(
                        "{} could not be completed. Details are in Transfers.",
                        format::plural(job.items_failed, "item", "items")
                    ))
                    .title(job.title.clone()),
                    cx,
                );
                self.show_transfers = true;
                cx.notify();
            }
            _ => {}
        }
        for tab in self.tabs.iter() {
            if tab.read(cx).shows_changes_in(&job.scope) {
                tab.update(cx, |tab, cx| tab.reload(cx));
            }
        }
    }

    // ----- Actions ---------------------------------------------------------------------------

    fn new_tab(&mut self, _: &NewTab, window: &mut Window, cx: &mut Context<Self>) {
        if let Some(location) = self.active_location(cx) {
            self.open_location(location, true, window, cx);
        }
    }

    fn close_tab(&mut self, _: &CloseTab, window: &mut Window, cx: &mut Context<Self>) {
        self.close_tab_at(self.tabs.front_index(), window, cx);
    }

    fn next_tab(&mut self, _: &NextTab, window: &mut Window, cx: &mut Context<Self>) {
        if self.tabs.show_next() {
            self.front_changed(window, cx);
        }
    }

    fn previous_tab(&mut self, _: &PreviousTab, window: &mut Window, cx: &mut Context<Self>) {
        if self.tabs.show_previous() {
            self.front_changed(window, cx);
        }
    }

    fn toggle_transfers(&mut self, _: &ToggleTransfers, _: &mut Window, cx: &mut Context<Self>) {
        self.show_transfers = !self.show_transfers;
        self.save_session(cx);
        cx.notify();
    }

    fn toggle_sidebar(&mut self, _: &ToggleSidebar, _: &mut Window, cx: &mut Context<Self>) {
        self.show_sidebar = !self.show_sidebar;
        self.save_session(cx);
        cx.notify();
    }

    /// Commands for the file list, when focus is elsewhere (the sidebar):
    /// hand them to the active tab.
    fn forward(&mut self, action: &dyn gpui_kit::Action, window: &mut Window, cx: &mut Context<Self>) {
        if let Some(tab) = self.tabs.front() {
            let focus = tab.read(cx).focus_handle(cx);
            window.focus(&focus, cx);
            let action = action.boxed_clone();
            window.defer(cx, move |window, cx| focus.dispatch_action(action.as_ref(), window, cx));
        }
    }

    // ----- Rendering -------------------------------------------------------------------------

    fn render_tabs(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = cx.theme().clone();
        let connections = &AppState::global(cx).read(cx).config.connections;
        // With one connection the badge says nothing; with several it tells same-named buckets apart.
        let badges = connections.len() > 1;
        let titles: Vec<(String, Option<gpui_kit::Div>)> = self
            .tabs
            .iter()
            .map(|t| {
                let id = &t.read(cx).location().connection_id;
                let badge = connections
                    .iter()
                    .find(|c| &c.id == id)
                    .filter(|_| badges)
                    .map(|c| sidebar::tab_badge(c, &theme).ml_3());
                (t.read(cx).location().title().to_owned(), badge)
            })
            .collect();
        let workspace = cx.weak_entity();
        TabBar::new("tabs")
            .selected_index(self.tabs.front_index())
            .on_click(cx.listener(|this, ix: &usize, window, cx| {
                this.tabs.activate(*ix);
                this.front_changed(window, cx);
            }))
            .on_reorder(move |from, to, window, cx| {
                let _ = workspace.update(cx, |this, cx| {
                    if this.tabs.reorder(from, to) {
                        this.save_session(cx);
                        cx.notify();
                    }
                    // The press that began the drag gave the tab the focus.
                    this.focus_front(window, cx);
                });
            })
            .children(titles.into_iter().enumerate().map(|(ix, (title, badge))| {
                Tab::new().label(title).when_some(badge, |tab, badge| tab.prefix(badge)).suffix(
                    Button::new(("close-tab", ix)).ghost().xsmall().icon(IconName::X).tooltip("Close tab").on_click(
                        cx.listener(move |this, _, window, cx| {
                            cx.stop_propagation();
                            this.close_tab_at(ix, window, cx)
                        }),
                    ),
                )
            }))
            .suffix(
                Button::new("new-tab")
                    .ghost()
                    .xsmall()
                    .icon(IconName::Plus)
                    .tooltip("New tab")
                    .on_click(|_, window, cx| window.dispatch_action(Box::new(NewTab), cx)),
            )
    }

    fn render_welcome(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = cx.theme();
        let has_connections = !AppState::global(cx).read(cx).config.connections.is_empty();
        v_flex()
            .size_full()
            .items_center()
            .justify_center()
            .gap_3()
            .p_8()
            .child(Icon::new(IconName::Database).large().text_color(theme.muted_foreground))
            .when(has_connections, |this| {
                this.child(div().text_lg().font_semibold().child("Pick a bucket")).child(
                    div()
                        .text_sm()
                        .text_color(theme.muted_foreground)
                        .child("Choose a bucket on the left to browse it. Ctrl-click opens it in a new tab."),
                )
            })
            .when(!has_connections, |this| {
                this.child(div().text_lg().font_semibold().child("Connect your storage"))
                    .child(div().text_sm().text_center().max_w_96().text_color(theme.muted_foreground).child(
                        "Bucky works with Amazon S3, Cloudflare R2, Backblaze B2, Wasabi, \
                                 DigitalOcean Spaces, MinIO and other S3-compatible storage.",
                    ))
                    .child(
                        Button::new("welcome-add")
                            .primary()
                            .icon(IconName::Plus)
                            .label("Add a connection")
                            .on_click(|_, window, cx| window.dispatch_action(Box::new(AddConnection), cx)),
                    )
            })
    }

    fn render_status(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = cx.theme();
        let (summary, selection) = match self.tabs.front() {
            Some(tab) => tab.read(cx).status_text(),
            None => (String::new(), None),
        };
        bottom_bar(theme)
            .px_3()
            .gap_3()
            .text_xs()
            .text_color(theme.muted_foreground)
            .child(div().truncate().child(SharedString::from(summary)))
            .when_some(selection, |this, s| this.child(div().text_color(theme.foreground).child(SharedString::from(s))))
            .child(div().flex_1())
            .child(self.indicator.clone())
    }
}

impl Render for Workspace {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = cx.theme().clone();
        let main = v_flex()
            .flex_1()
            .min_w_0()
            .h_full()
            .map(|this| match self.tabs.front().cloned() {
                Some(tab) => this.child(self.render_tabs(cx)).child(div().flex_1().min_h_0().child(tab)),
                None => this.child(div().flex_1().min_h_0().child(self.render_welcome(cx))),
            })
            .when(self.show_transfers, |this| {
                this.child(
                    div().h_56().flex_shrink_0().border_t_1().border_color(theme.border).child(self.panel.clone()),
                )
            })
            .child(self.render_status(cx));

        let workspace = cx.entity().downgrade();
        let forward = move |action: &dyn gpui_kit::Action, window: &mut Window, cx: &mut App| {
            let _ = workspace.update(cx, |this, cx| this.forward(action, window, cx));
        };
        let root = h_flex()
            .id("workspace")
            // The mouse's back and forward buttons, anywhere in the window.
            .on_mouse_down(
                MouseButton::Navigate(NavigationDirection::Back),
                cx.listener(|this, _, window, cx| this.forward(&GoBack, window, cx)),
            )
            .on_mouse_down(
                MouseButton::Navigate(NavigationDirection::Forward),
                cx.listener(|this, _, window, cx| this.forward(&GoForward, window, cx)),
            )
            .track_focus(&self.focus)
            .size_full()
            .items_stretch()
            .bg(theme.background)
            .text_color(theme.foreground)
            .on_action(cx.listener(Self::new_tab))
            .on_action(cx.listener(Self::close_tab))
            .on_action(cx.listener(Self::next_tab))
            .on_action(cx.listener(Self::previous_tab))
            .on_action(cx.listener(Self::toggle_transfers))
            .on_action(cx.listener(Self::toggle_sidebar))
            .on_action(cx.listener(|_, _: &AddConnection, window, cx| connection_dialog::open(None, window, cx)))
            .on_action(cx.listener(|_, _: &About, window, cx| dialogs::about(window, cx)))
            .on_action(cx.listener(|_, _: &Quit, _, cx| cx.quit()));
        forward_tab_commands(root, forward)
            .when(self.show_sidebar, |this| this.child(sidebar::render(self, cx)))
            .child(main)
    }
}

/// A path with the home directory shortened to `~`.
fn display_path(path: &Path) -> String {
    match dirs::home_dir().and_then(|home| path.strip_prefix(&home).ok().map(|rest| rest.to_path_buf())) {
        Some(rest) if rest.as_os_str().is_empty() => "~".to_owned(),
        Some(rest) => format!("~/{}", rest.display()),
        None => path.display().to_string(),
    }
}

/// The strip along the bottom of the window; the sidebar's matches the status bar's so they line up.
pub fn bottom_bar(theme: &Theme) -> Div {
    h_flex().h_8().flex_shrink_0().border_t_1().border_color(theme.border)
}

fn write_session(path: &Path, session: &SavedSession) -> std::io::Result<()> {
    let text = serde_json::to_vec_pretty(session).map_err(std::io::Error::other)?;
    bucky_core::paths::write_private(path, &text)
}

/// "Saved 3 files to ~/Downloads", with a button that shows them.
fn notify_saved(path: PathBuf, files: u64, window: &mut Window, cx: &mut App) {
    let (what, folder) = if path.is_dir() {
        (format::plural(files, "file", "files"), path.as_path())
    } else {
        let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        (format!("“{name}”"), path.parent().unwrap_or(&path))
    };
    let message = format!("Saved {what} to {}", display_path(folder));
    let note = Notification::success(message)
        .title("Download complete")
        .action(move |_, _, _| {
            let path = path.clone();
            Button::new("reveal").small().label("Show in folder").on_click(move |_, _, cx| {
                cx.reveal_path(&path);
            })
        })
        .autohide(true);
    window.push_notification(note, cx);
}
