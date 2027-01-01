//! The transfer list: a model that samples the engine while work runs, the
//! panel listing jobs, and the status-bar indicator.

use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};

use bucky_core::drag_out::DragState;
use bucky_core::format;
use bucky_core::session::Session;
use bucky_core::transfers::{JobId, JobKind, JobSnapshot, JobStatus, Total, Transfers};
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
/// The shortest span a transfer's speed is measured over.
const RATE_SPAN: Duration = Duration::from_millis(500);

#[derive(Clone)]
pub struct JobRow {
    pub snapshot: JobSnapshot,
    /// Bytes per second, smoothed; `None` until any have moved.
    pub rate: Option<f64>,
}

/// Measures how fast a job moves bytes.
struct Meter {
    /// When the current span began, and the bytes moved by then.
    since: Instant,
    bytes: u64,
    rate: Option<f64>,
}

impl Meter {
    fn new(now: Instant, bytes: u64) -> Self {
        Self { since: now, bytes, rate: None }
    }

    fn sample(&mut self, now: Instant, bytes: u64) {
        let elapsed = now.duration_since(self.since);
        if elapsed < RATE_SPAN {
            return;
        }
        let moved = bytes.saturating_sub(self.bytes);
        let measured = moved as f64 / elapsed.as_secs_f64();
        self.rate = match self.rate {
            // Listing and connecting come first; that wait says nothing about the speed.
            None => (moved > 0).then_some(measured),
            Some(rate) => Some(rate * 0.6 + measured * 0.4),
        };
        self.since = now;
        self.bytes = bytes;
    }
}

pub enum TransfersEvent {
    Finished(JobSnapshot),
}

pub struct TransfersModel {
    transfers: Arc<Transfers>,
    rows: Vec<JobRow>,
    meters: HashMap<JobId, Meter>,
    poll: Option<Task<()>>,
}

struct GlobalTransfers(Entity<TransfersModel>);

impl Global for GlobalTransfers {}

impl EventEmitter<TransfersEvent> for TransfersModel {}

impl TransfersModel {
    pub fn init(transfers: Arc<Transfers>, cx: &mut App) {
        let entity = cx.new(|_| Self { transfers, rows: Vec::new(), meters: HashMap::new(), poll: None });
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
                    for job in this.transfers.take_finished() {
                        cx.emit(TransfersEvent::Finished(job));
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
        self.meters.retain(|id, _| snapshots.iter().any(|s| s.id == *id));
        self.rows = snapshots
            .into_iter()
            .rev()
            .map(|snapshot| {
                let meter = self.meters.entry(snapshot.id).or_insert_with(|| Meter::new(now, snapshot.bytes_done));
                meter.sample(now, snapshot.bytes_done);
                JobRow { rate: meter.rate, snapshot }
            })
            .collect();
    }

    pub fn cancel(&mut self, id: JobId, cx: &mut Context<Self>) {
        self.transfers.cancel(id);
        self.sample();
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

    /// Combined progress of running jobs, 0–1, when it can be measured. One
    /// being cancelled makes none.
    pub fn overall_fraction(&self) -> Option<f32> {
        let (done, total) = self
            .rows
            .iter()
            .filter_map(|r| match (&r.snapshot.status, r.snapshot.total) {
                (JobStatus::Running, Total::Counted { bytes, .. }) => Some((r.snapshot.bytes_done, bytes)),
                _ => None,
            })
            .fold((0u64, 0u64), |(d, t), (done, total)| (d + done, t + total));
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
        JobStatus::Running => match s.total {
            Total::Counting => "Preparing…".to_owned(),
            // Nothing in it has a size: a deletion, or only empty objects.
            Total::Counted { items, bytes: 0 } => {
                format!("{} of {}", format::count(s.items_done), format::plural(items, "item", "items"))
            }
            Total::Counted { bytes, .. } => {
                let mut text = format!("{} of {}", format::size(s.bytes_done), format::size(bytes));
                // The rate of a transfer that stalls fades out; the last of it isn't worth showing.
                if let Some(rate) = row.rate.filter(|rate| *rate > 1.0) {
                    text.push_str(&format!(" · {}", format::rate(rate)));
                    let left = bytes.saturating_sub(s.bytes_done) as f64 / rate;
                    if left >= 1.0 {
                        text.push_str(&format!(" · {} left", format::duration(left as u64)));
                    }
                }
                text
            }
        },
        JobStatus::Cancelling => "Cancelling…".to_owned(),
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
                    .children(match &s.status {
                        JobStatus::Running => Some(
                            Button::new(("cancel", id))
                                .ghost()
                                .xsmall()
                                .icon(IconName::Close)
                                .tooltip("Cancel")
                                .on_click(cx.listener(move |this, _, _, cx| {
                                    this.model.update(cx, |m, cx| m.cancel(id, cx));
                                })),
                        ),
                        JobStatus::Cancelling => None,
                        _ => Some(
                            Button::new(("dismiss", id))
                                .ghost()
                                .xsmall()
                                .icon(IconName::Close)
                                .tooltip("Remove from list")
                                .on_click(cx.listener(move |this, _, _, cx| {
                                    this.model.update(cx, |m, cx| m.dismiss(id, cx));
                                })),
                        ),
                    }),
            )
            .when(s.status == JobStatus::Running, |this| {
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

#[cfg(test)]
mod tests {
    use super::*;

    /// The rates of a job that has moved `bytes` by the end of each second.
    fn rates(bytes: &[u64]) -> Vec<Option<f64>> {
        let start = Instant::now();
        let mut meter = Meter::new(start, 0);
        (1..)
            .zip(bytes)
            .map(|(second, bytes)| {
                meter.sample(start + Duration::from_secs(second), *bytes);
                meter.rate
            })
            .collect()
    }

    #[test]
    fn the_speed_is_measured_from_the_first_bytes_on_and_then_smoothed() {
        // Listed for two seconds, then 1000 B/s: at full speed at once, not averaged with the wait.
        assert_eq!(rates(&[0, 0, 1000, 2000]), [None, None, Some(1000.0), Some(1000.0)]);
        // A stall fades the speed, and what follows it is averaged in.
        assert_eq!(rates(&[1000, 1000, 2000]), [Some(1000.0), Some(600.0), Some(760.0)]);
        // A retry takes back what the failed attempt sent.
        assert_eq!(rates(&[1000, 500, 1500]), [Some(1000.0), Some(600.0), Some(760.0)]);
    }

    #[test]
    fn a_burst_between_two_ticks_is_not_taken_for_the_speed() {
        let start = Instant::now();
        let mut meter = Meter::new(start, 0);
        meter.sample(start + TICK, 1000);
        assert_eq!(meter.rate, None);
        meter.sample(start + RATE_SPAN, 1000);
        assert_eq!(meter.rate, Some(2000.0));
    }
}
