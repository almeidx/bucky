//! The transfer list: a model that samples the engine while work runs, the
//! panel listing jobs, and the status-bar indicator.

use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};

use bucky_core::drag_out::DragState;
use bucky_core::format;
use bucky_core::session::Session;
use bucky_core::transfers::{JobId, JobKind, JobSnapshot, JobStatus, Transfers};
use gpui_kit::assets::IconName;
use gpui_kit::component::button::{Button, ButtonVariants};
use gpui_kit::component::progress::Progress;
use gpui_kit::component::{ActiveTheme, Icon, Sizable, StyledExt, h_flex, v_flex};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, AppContext, Context, Entity, EventEmitter, Global, InteractiveElement, IntoElement, ParentElement, Render,
    SharedString, StatefulInteractiveElement, Styled, Task, Window, div,
};

use crate::app_state;
use crate::dialogs;

const TICK: Duration = Duration::from_millis(100);

#[derive(Clone)]
pub struct JobRow {
    pub snapshot: JobSnapshot,
    /// Bytes per second, smoothed.
    pub rate: f64,
}

pub enum TransfersEvent {
    Finished(JobSnapshot),
}

pub struct TransfersModel {
    transfers: Arc<Transfers>,
    rows: Vec<JobRow>,
    samples: HashMap<JobId, (Instant, u64, f64)>,
    poll: Option<Task<()>>,
}

struct GlobalTransfers(Entity<TransfersModel>);

impl Global for GlobalTransfers {}

impl EventEmitter<TransfersEvent> for TransfersModel {}

impl TransfersModel {
    pub fn init(transfers: Arc<Transfers>, cx: &mut App) {
        let entity = cx.new(|_| Self { transfers, rows: Vec::new(), samples: HashMap::new(), poll: None });
        cx.set_global(GlobalTransfers(entity));
    }

    pub fn global(cx: &App) -> Entity<Self> {
        cx.global::<GlobalTransfers>().0.clone()
    }

    pub fn rows(&self) -> &[JobRow] {
        &self.rows
    }

    /// Start a job on the engine and follow its progress.
    fn start(&mut self, start: impl FnOnce(&Arc<Transfers>) -> JobId, cx: &mut Context<Self>) -> JobId {
        let id = start(&self.transfers);
        self.sample();
        self.ensure_polling(cx);
        cx.notify();
        id
    }

    fn ensure_polling(&mut self, cx: &mut Context<Self>) {
        if self.poll.is_some() {
            return;
        }
        self.poll = Some(cx.spawn(async move |this, cx| {
            loop {
                cx.background_executor().timer(TICK).await;
                let running = this.update(cx, |this, cx| {
                    let running = this.transfers.has_running();
                    for id in this.transfers.take_finished() {
                        if let Some(snapshot) = this.transfers.snapshot(id) {
                            cx.emit(TransfersEvent::Finished(snapshot));
                        }
                    }
                    this.sample();
                    cx.notify();
                    if !running {
                        this.poll = None;
                    }
                    running
                });
                if !matches!(running, Ok(true)) {
                    break;
                }
            }
        }));
    }

    fn sample(&mut self) {
        let now = Instant::now();
        let snapshots = self.transfers.snapshots();
        self.samples.retain(|id, _| snapshots.iter().any(|s| s.id == *id));
        self.rows = snapshots
            .into_iter()
            .rev()
            .map(|snapshot| {
                let entry = self.samples.entry(snapshot.id).or_insert((now, snapshot.bytes_done, 0.0));
                let elapsed = now.duration_since(entry.0).as_secs_f64();
                if elapsed >= 0.5 {
                    let instant = snapshot.bytes_done.saturating_sub(entry.1) as f64 / elapsed;
                    entry.2 = if entry.2 == 0.0 { instant } else { entry.2 * 0.6 + instant * 0.4 };
                    entry.0 = now;
                    entry.1 = snapshot.bytes_done;
                }
                JobRow { rate: entry.2, snapshot }
            })
            .collect();
    }

    pub fn cancel(&mut self, id: JobId, cx: &mut Context<Self>) {
        self.transfers.cancel(id);
        cx.notify();
    }

    pub fn dismiss(&mut self, id: JobId, cx: &mut Context<Self>) {
        self.transfers.dismiss(id);
        self.sample();
        cx.notify();
    }

    pub fn clear_finished(&mut self, cx: &mut Context<Self>) {
        self.transfers.clear_finished();
        self.sample();
        cx.notify();
    }

    /// What the drag-out job `id` has to offer.
    pub fn drag_state(&self, id: JobId) -> DragState {
        self.transfers.drag_state(id)
    }

    /// List a drag-out job, which starts out hidden.
    pub fn reveal(&mut self, id: JobId, cx: &mut Context<Self>) {
        self.transfers.reveal(id);
        self.sample();
        cx.notify();
    }

    /// Delete what a drag-out job downloaded, stopping it first if it still runs.
    pub fn discard(&mut self, id: JobId, cx: &mut Context<Self>) {
        self.transfers.discard(id);
        self.sample();
        cx.notify();
    }

    pub fn running_count(&self) -> usize {
        self.rows.iter().filter(|r| !r.snapshot.status.is_finished()).count()
    }

    pub fn failed_count(&self) -> usize {
        self.rows.iter().filter(|r| matches!(r.snapshot.status, JobStatus::Failed(_) | JobStatus::Partial)).count()
    }

    /// Combined progress of running jobs, 0–1, when it can be measured.
    pub fn overall_fraction(&self) -> Option<f32> {
        let (done, total) = self
            .rows
            .iter()
            .filter(|r| !r.snapshot.status.is_finished())
            .fold((0u64, 0u64), |(d, t), r| (d + r.snapshot.bytes_done, t + r.snapshot.bytes_total));
        (total > 0).then(|| (done as f64 / total as f64).min(1.0) as f32)
    }
}

/// Start a job once the connection's session is ready; when there is no
/// session (no keys, say), tell the user why.
pub fn start_job(
    connection_id: &str,
    start: impl FnOnce(&Arc<Transfers>, Arc<Session>) -> JobId + 'static,
    window: &mut Window,
    cx: &mut App,
) {
    let session = app_state::session(connection_id, cx);
    window
        .spawn(cx, async move |cx| {
            let result = session.await;
            cx.update(|window, cx| match result {
                Ok(session) => {
                    TransfersModel::global(cx).update(cx, |model, cx| model.start(|t| start(t, session), cx));
                }
                Err(error) => dialogs::notify_error(window, cx, &error),
            })
            .ok();
        })
        .detach();
}

/// [`start_job`] for a caller that needs the job's id: the job starts at once when the
/// connection's session is already open, as it is while its objects are listed, and not at all
/// otherwise.
pub fn start_job_now(
    connection_id: &str,
    start: impl FnOnce(&Arc<Transfers>, Arc<Session>) -> JobId,
    cx: &mut App,
) -> Option<JobId> {
    let session = app_state::session(connection_id, cx).peek()?.as_ref().ok()?.clone();
    Some(TransfersModel::global(cx).update(cx, |model, cx| model.start(|t| start(t, session), cx)))
}

/// One line of detail under a job's title.
pub fn job_detail(row: &JobRow) -> String {
    let s = &row.snapshot;
    match &s.status {
        JobStatus::Running => {
            if s.bytes_total > 0 {
                let mut text = format!("{} of {}", format::size(s.bytes_done), format::size(s.bytes_total));
                if row.rate > 1.0 {
                    text.push_str(&format!(" · {}", format::rate(row.rate)));
                    let left = s.bytes_total.saturating_sub(s.bytes_done) as f64 / row.rate;
                    if left.is_finite() && left >= 1.0 {
                        text.push_str(&format!(" · {} left", format::duration(left as u64)));
                    }
                }
                text
            } else if s.items_total > 0 {
                format!("{} of {}", format::count(s.items_done), format::plural(s.items_total, "item", "items"))
            } else if s.items_done > 0 {
                format!("{} done", format::plural(s.items_done, "item", "items"))
            } else {
                "Preparing…".to_owned()
            }
        }
        JobStatus::Done => {
            let what = match s.kind {
                JobKind::Delete => format!("Deleted {}", format::plural(s.items_done, "item", "items")),
                JobKind::Rename => "Renamed".to_owned(),
                JobKind::Move => format!("Moved {}", format::plural(s.items_done, "object", "objects")),
                JobKind::Copy => format!("Copied {}", format::plural(s.items_done, "object", "objects")),
                JobKind::DeleteBucket => "Deleted the bucket".to_owned(),
                JobKind::Open => "Opened".to_owned(),
                JobKind::Upload | JobKind::Download | JobKind::DragOut => {
                    format!("{} · {}", format::plural(s.items_done, "file", "files"), format::size(s.bytes_done))
                }
            };
            match s.elapsed.as_secs() {
                0..2 => what,
                secs => format!("{what} in {}", format::duration(secs)),
            }
        }
        JobStatus::Partial => format!("{} failed, {} done", format::count(s.items_failed), format::count(s.items_done)),
        JobStatus::Failed(message) => message.clone(),
        JobStatus::Cancelled => "Cancelled".to_owned(),
    }
}

fn kind_icon(kind: JobKind) -> IconName {
    match kind {
        JobKind::Upload => IconName::ArrowUp,
        JobKind::Download | JobKind::Open | JobKind::DragOut => IconName::ArrowDown,
        JobKind::Delete | JobKind::DeleteBucket => IconName::Trash,
        JobKind::Rename => IconName::Replace,
        JobKind::Move => IconName::FolderInput,
        JobKind::Copy => IconName::Copy,
    }
}

/// The list of jobs, shown under the file list.
pub struct TransfersPanel {
    model: Entity<TransfersModel>,
    expanded: Option<JobId>,
}

impl TransfersPanel {
    pub fn new(cx: &mut Context<Self>) -> Self {
        let model = TransfersModel::global(cx);
        cx.observe(&model, |_, _, cx| cx.notify()).detach();
        Self { model, expanded: None }
    }

    fn render_row(&self, row: &JobRow, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = cx.theme();
        let s = &row.snapshot;
        let id = s.id;
        let (detail_color, status_icon) = match &s.status {
            JobStatus::Failed(_) => (theme.danger, Some((IconName::CircleX, theme.danger))),
            JobStatus::Partial => (theme.warning, Some((IconName::TriangleAlert, theme.warning))),
            JobStatus::Done => (theme.muted_foreground, Some((IconName::CircleCheck, theme.success))),
            _ => (theme.muted_foreground, None),
        };
        let running = !s.status.is_finished();
        let failures = if self.expanded == Some(id) { s.failures.clone() } else { Default::default() };
        let can_expand = !s.failures.is_empty();
        v_flex()
            .id(("job", id))
            .px_3()
            .py_2()
            .gap_1()
            .border_b_1()
            .border_color(theme.border)
            .child(
                h_flex()
                    .gap_2()
                    .child(Icon::new(kind_icon(s.kind)).small().text_color(theme.muted_foreground))
                    .child(div().flex_1().min_w_0().truncate().text_sm().child(s.title.clone()))
                    .when_some(status_icon, |this, (icon, color)| this.child(Icon::new(icon).small().text_color(color)))
                    .when(can_expand, |this| {
                        let open = self.expanded == Some(id);
                        this.child(
                            Button::new(("details", id))
                                .ghost()
                                .xsmall()
                                .label(if open { "Hide errors" } else { "Show errors" })
                                .on_click(cx.listener(move |this, _, _, cx| {
                                    this.expanded = if this.expanded == Some(id) { None } else { Some(id) };
                                    cx.notify();
                                })),
                        )
                    })
                    .child(if running {
                        Button::new(("cancel", id)).ghost().xsmall().icon(IconName::Close).tooltip("Cancel").on_click(
                            cx.listener(move |this, _, _, cx| {
                                this.model.update(cx, |m, cx| m.cancel(id, cx));
                            }),
                        )
                    } else {
                        Button::new(("dismiss", id))
                            .ghost()
                            .xsmall()
                            .icon(IconName::Close)
                            .tooltip("Remove from list")
                            .on_click(cx.listener(move |this, _, _, cx| {
                                this.model.update(cx, |m, cx| m.dismiss(id, cx));
                            }))
                    }),
            )
            .when(running, |this| {
                this.child(
                    Progress::new(("progress", id))
                        .value(s.fraction().map_or(0.0, |f| f * 100.0))
                        .loading(s.fraction().is_none()),
                )
            })
            .child(div().text_xs().text_color(detail_color).truncate().child(job_detail(row)))
            .children(failures.into_iter().map(|(item, message)| {
                div()
                    .text_xs()
                    .text_color(theme.muted_foreground)
                    .truncate()
                    .child(SharedString::from(format!("{item}: {message}")))
            }))
    }
}

impl Render for TransfersPanel {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let rows = self.model.read(cx).rows().to_vec();
        let has_finished = rows.iter().any(|r| r.snapshot.status.is_finished());
        let rendered: Vec<_> = rows.iter().map(|row| self.render_row(row, cx).into_any_element()).collect();
        let theme = cx.theme();
        v_flex()
            .size_full()
            .bg(theme.background)
            .child(
                h_flex()
                    .h_8()
                    .px_3()
                    .gap_2()
                    .border_b_1()
                    .border_color(theme.border)
                    .child(div().flex_1().text_sm().font_semibold().child("Transfers"))
                    .when(has_finished, |this| {
                        this.child(Button::new("clear-finished").ghost().xsmall().label("Clear finished").on_click(
                            cx.listener(|this, _, _, cx| {
                                this.model.update(cx, |m, cx| m.clear_finished(cx));
                            }),
                        ))
                    })
                    .child(
                        Button::new("hide-transfers")
                            .ghost()
                            .xsmall()
                            .icon(IconName::ChevronDown)
                            .tooltip("Hide transfers")
                            .on_click(|_, window, cx| {
                                window.dispatch_action(Box::new(crate::actions::ToggleTransfers), cx)
                            }),
                    ),
            )
            .child(
                div()
                    .id("transfer-rows")
                    .flex_1()
                    .min_h_0()
                    .overflow_y_scroll()
                    .when(rows.is_empty(), |this| {
                        this.child(
                            div()
                                .p_4()
                                .text_sm()
                                .text_color(theme.muted_foreground)
                                .child("Uploads, downloads and deletions appear here."),
                        )
                    })
                    .children(rendered),
            )
    }
}

/// "2 transfers · 45%" in the status bar; opens the panel.
pub struct TransfersIndicator {
    model: Entity<TransfersModel>,
}

impl TransfersIndicator {
    pub fn new(cx: &mut Context<Self>) -> Self {
        let model = TransfersModel::global(cx);
        cx.observe(&model, |_, _, cx| cx.notify()).detach();
        Self { model }
    }
}

impl Render for TransfersIndicator {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let model = self.model.read(cx);
        let running = model.running_count();
        let failed = model.failed_count();
        let fraction = model.overall_fraction();
        let label = if running > 0 {
            let mut text = format::plural(running as u64, "transfer", "transfers");
            if let Some(f) = fraction {
                text.push_str(&format!(" · {:.0}%", f * 100.0));
            }
            text
        } else if failed > 0 {
            format::plural(failed as u64, "transfer failed", "transfers failed")
        } else {
            "Transfers".to_owned()
        };
        let theme = cx.theme();
        let mut button = Button::new("transfers-indicator")
            .ghost()
            .xsmall()
            .label(label)
            .icon(if failed > 0 && running == 0 { IconName::TriangleAlert } else { IconName::ArrowUpDown })
            .on_click(|_, window, cx| window.dispatch_action(Box::new(crate::actions::ToggleTransfers), cx));
        if failed > 0 && running == 0 {
            button = button.text_color(theme.warning);
        }
        h_flex()
            .gap_2()
            .when_some(fraction.filter(|_| running > 0), |this, f| {
                this.child(div().w_16().child(Progress::new("overall").value(f * 100.0)))
            })
            .child(button)
    }
}
