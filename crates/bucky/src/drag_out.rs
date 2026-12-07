//! Dragging objects out of the window, to download them wherever they are dropped.
//!
//! The application they are dropped on copies them from local paths, and GPUI asks for those
//! paths once, when the pointer leaves the window. So the files have to be on disk by then: a
//! small selection is downloaded into the cache as soon as its drag starts, anything else when
//! it first leaves the window. A drag hands over only what has completely arrived; one that
//! leaves too early stays an ordinary drag, its download carries on, and the same selection can
//! be dragged out again once it is done.

use std::rc::Rc;
use std::time::Duration;

use bucky_core::drag_out::{self, DragState};
use bucky_core::format;
use bucky_core::listing::key_label;
use bucky_core::transfers::{JobId, JobSnapshot, RemoteItem};
use gpui_kit::component::WindowExt;
use gpui_kit::component::notification::Notification;
use gpui_kit::{App, ExternalDragPayload, FileDragPaths, Global, Window};

use crate::app_state::AppState;
use crate::transfers_ui::{TransfersModel, start_job_now};

/// How long downloaded files are kept: after they were handed to another application, which
/// may still be copying them, or after they became ready without being dragged out again.
const KEEP: Duration = Duration::from_secs(15 * 60);

/// Objects and folders of one bucket, dragged together.
#[derive(PartialEq, Eq)]
struct Selection {
    connection_id: String,
    bucket: String,
    items: Vec<RemoteItem>,
}

/// A selection's download into the cache.
struct Download {
    selection: Rc<Selection>,
    job: JobId,
    /// Its drag left the window, so the user is waiting for it. One that is not wanted is
    /// dropped when its drag ends.
    wanted: bool,
}

#[derive(Default)]
struct DragOut {
    /// What the drag in progress carries, until it leaves the window.
    dragged: Option<Rc<Selection>>,
    /// Downloads that were not handed over yet.
    downloads: Vec<Download>,
}

impl Global for DragOut {}

/// A drag of `items` began. Where drags can leave the window, a small selection starts
/// downloading now, to be complete by the time it does.
pub fn started(connection_id: String, bucket: String, items: Vec<RemoteItem>, cx: &mut App) {
    let selection = Rc::new(Selection { connection_id, bucket, items });
    // GPUI keeps its own answer (`can_start_external_drag`) to itself; only its Wayland
    // windows start file drags.
    let leaves_window = cx.compositor_name() == "Wayland";
    if leaves_window && drag_out::prefetch(&selection.items) && existing(&selection, cx).is_none() {
        download(&selection, false, cx);
    }
    cx.default_global::<DragOut>().dragged = Some(selection);
}

/// The pointer left the window with the drag: the dragged files, when all of them are on disk.
/// Otherwise the drag stays as it is, and their download starts or carries on for a second try.
pub fn leaving(window: &mut Window, cx: &mut App) -> Option<ExternalDragPayload> {
    let selection = cx.default_global::<DragOut>().dragged.take()?;
    match existing(&selection, cx) {
        Some((job, DragState::Ready(files))) => {
            // Handed over once: dragging the same selection again downloads it afresh.
            cx.default_global::<DragOut>().downloads.retain(|download| download.job != job);
            TransfersModel::global(cx).update(cx, |model, cx| model.reveal(job, cx));
            discard_later(job, true, cx);
            return Some(ExternalDragPayload::Files(FileDragPaths::new(files)));
        }
        Some((job, _)) => {
            let downloads = &mut cx.default_global::<DragOut>().downloads;
            if let Some(download) = downloads.iter_mut().find(|download| download.job == job) {
                download.wanted = true;
            }
            TransfersModel::global(cx).update(cx, |model, cx| model.reveal(job, cx));
        }
        None => {
            let (files, bytes) = drag_out::listed_size(&selection.items);
            if let Err(error) = drag_out::check_size(files, bytes) {
                window.push_notification(Notification::warning(error.message().to_owned()), cx);
                return None;
            }
            if !download(&selection, true, cx) {
                return None;
            }
        }
    }
    let what = match selection.items.as_slice() {
        [one] => format!("“{}”", key_label(&one.key)),
        many => format::plural(many.len() as u64, "item", "items"),
    };
    window.push_notification(
        Notification::info(format!(
            "{what} must be downloaded first. Drag out again when Transfers shows the download is done."
        ))
        .title("Not ready to drop yet"),
        cx,
    );
    None
}

/// The drag is over. A download it started is dropped if the pointer never left the window:
/// the rows were moved, or let go.
pub fn ended(cx: &mut App) {
    let state = cx.default_global::<DragOut>();
    state.dragged = None;
    let (kept, unwanted): (Vec<_>, Vec<_>) =
        std::mem::take(&mut state.downloads).into_iter().partition(|download| download.wanted);
    state.downloads = kept;
    if !unwanted.is_empty() {
        TransfersModel::global(cx).update(cx, |model, cx| {
            for download in unwanted {
                model.discard(download.job, cx);
            }
        });
    }
}

/// A download shown in Transfers ended. A complete one is announced and kept for `KEEP`, to be
/// dragged out; any other left nothing to wait for.
pub fn finished(job: &JobSnapshot, window: &mut Window, cx: &mut App) {
    let ready = matches!(TransfersModel::global(cx).read(cx).drag_state(job.id), DragState::Ready(_));
    let downloads = &mut cx.default_global::<DragOut>().downloads;
    let Some(at) = downloads.iter().position(|download| download.job == job.id) else {
        return;
    };
    if !ready {
        downloads.remove(at);
        return;
    }
    discard_later(job.id, false, cx);
    window.push_notification(
        Notification::success("Downloaded. Drag the same selection out of the window again to drop it.")
            .title(job.title.clone()),
        cx,
    );
}

/// The download made for `selection` and what it has to offer, unless nothing is left of it.
fn existing(selection: &Selection, cx: &mut App) -> Option<(JobId, DragState)> {
    let downloads = &cx.try_global::<DragOut>()?.downloads;
    let job = downloads.iter().find(|download| *download.selection == *selection)?.job;
    let state = TransfersModel::global(cx).read(cx).drag_state(job);
    if state == DragState::Gone {
        cx.default_global::<DragOut>().downloads.retain(|download| download.job != job);
        return None;
    }
    Some((job, state))
}

/// Start downloading `selection` into the cache, listed in Transfers at once when it is
/// `wanted`. `false` when its connection has no open session to download with.
fn download(selection: &Rc<Selection>, wanted: bool, cx: &mut App) -> bool {
    let cache = AppState::global(cx).read(cx).paths.drag_cache_dir();
    let (bucket, items) = (selection.bucket.clone(), selection.items.clone());
    let started = start_job_now(
        &selection.connection_id,
        move |transfers, session| {
            let job = transfers.drag_out(session, bucket, items, cache);
            if wanted {
                transfers.reveal(job);
            }
            job
        },
        cx,
    );
    let Some(job) = started else {
        return false;
    };
    cx.default_global::<DragOut>().downloads.push(Download { selection: selection.clone(), job, wanted });
    true
}

/// Delete a download's files after `KEEP`: those of one handed over, in any case; those of one
/// still waiting to be dragged out, unless it is handed over before then.
fn discard_later(job: JobId, handed_over: bool, cx: &mut App) {
    let model = TransfersModel::global(cx).downgrade();
    cx.spawn(async move |cx| {
        cx.background_executor().timer(KEEP).await;
        let _ = model.update(cx, |model, cx| {
            if !handed_over {
                let downloads = &mut cx.default_global::<DragOut>().downloads;
                let Some(at) = downloads.iter().position(|download| download.job == job) else {
                    return;
                };
                downloads.remove(at);
            }
            model.discard(job, cx);
        });
    })
    .detach();
}
