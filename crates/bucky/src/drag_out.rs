//! Dragging objects out of the window, to download them wherever they are dropped.
//!
//! The application they are dropped on copies them from local paths, and GPUI asks for those
//! paths once, when the pointer leaves the window. So the files have to be on disk by then: a
//! small selection is downloaded into the cache as soon as its drag starts, anything else when
//! it first leaves the window. A drag hands over only what has completely arrived; one that
//! leaves too early stays an ordinary drag, its download carries on, and the same selection can
//! be dragged out again once it is done.

use std::path::PathBuf;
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

/// How long the notice that files are ready stays. Longer than others: whoever waited for the
/// download may be looking at another window, and has to act on it.
const READY_NOTICE_TIME: Duration = Duration::from_secs(60);

/// Marks that notice, with its job, so that it goes once the files are dragged out.
struct ReadyNotice;

/// Objects and folders of one bucket, dragged together.
#[derive(PartialEq, Eq)]
struct Selection {
    connection_id: String,
    bucket: String,
    items: Vec<RemoteItem>,
}

/// How far a download has come on its way to another application.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Stage {
    /// Its drag is still inside the window, and may well end there.
    Ahead,
    /// Its drag left the window before every file had arrived, so the user is waiting for it.
    Wanted,
    /// Every file has arrived, and the user was told to drag the selection out again.
    Ready,
    /// Another application was given the files and may still be copying them.
    HandedOver,
}

/// A selection's download into the cache.
struct Download {
    selection: Rc<Selection>,
    job: JobId,
    stage: Stage,
}

/// What has to follow when a drag leaves the window.
#[derive(Debug, PartialEq, Eq)]
enum Leaving {
    /// The drag takes along the files this job downloaded.
    HandOver(JobId, Vec<(PathBuf, bool)>),
    /// This job is still downloading the files.
    Wait(JobId),
    /// The files have to be downloaded first.
    Download,
}

/// The drag in progress and the downloads behind this and earlier ones. The methods only move
/// downloads between stages and say what has to follow; the functions below do it.
#[derive(Default)]
struct DragOut {
    /// What the drag in progress carries, until it leaves the window.
    dragged: Option<Rc<Selection>>,
    downloads: Vec<Download>,
}

impl Global for DragOut {}

impl DragOut {
    /// The download a drag of `selection` can use. Files are handed over once: dragging the
    /// same selection again downloads it afresh.
    fn usable(&mut self, selection: &Selection) -> Option<&mut Download> {
        self.downloads
            .iter_mut()
            .find(|download| download.stage != Stage::HandedOver && *download.selection == *selection)
    }

    fn remove(&mut self, job: JobId) {
        self.downloads.retain(|download| download.job != job);
    }

    /// A drag of `selection` began, whose usable download has `state`. Whether to download it
    /// ahead.
    fn started(&mut self, selection: Rc<Selection>, state: &DragState) -> bool {
        let gone = *state == DragState::Gone;
        if gone && let Some(job) = self.usable(&selection).map(|download| download.job) {
            self.remove(job);
        }
        let ahead = gone && drag_out::prefetch(&selection.items);
        self.dragged = Some(selection);
        ahead
    }

    /// The drag of `selection` left the window. Its usable download has `state`.
    fn leaving(&mut self, selection: &Selection, state: DragState) -> Leaving {
        let Some(download) = self.usable(selection) else {
            return Leaving::Download;
        };
        let job = download.job;
        match state {
            DragState::Ready(files) => {
                download.stage = Stage::HandedOver;
                Leaving::HandOver(job, files)
            }
            DragState::Downloading => {
                download.stage = Stage::Wanted;
                Leaving::Wait(job)
            }
            DragState::Gone => {
                self.remove(job);
                Leaving::Download
            }
        }
    }

    /// The drag is over. The downloads to discard: those whose drag never left the window.
    fn ended(&mut self) -> Vec<JobId> {
        self.dragged = None;
        self.downloads.extract_if(.., |download| download.stage == Stage::Ahead).map(|download| download.job).collect()
    }

    /// Job `job` ended, with every file in place if `complete`. Whether to announce its files
    /// and to keep them for `KEEP`.
    fn finished(&mut self, job: JobId, complete: bool) -> bool {
        let Some(download) = self.downloads.iter_mut().find(|download| download.job == job) else {
            return false;
        };
        match download.stage {
            Stage::Wanted if complete => {
                download.stage = Stage::Ready;
                true
            }
            Stage::Wanted => {
                self.remove(job);
                false
            }
            // Handed over between the job's end and this news of it, or decided by its drag.
            Stage::Ahead | Stage::Ready | Stage::HandedOver => false,
        }
    }

    /// `KEEP` ran out for a download that was in `stage` when it began. Whether to discard it:
    /// not when it was handed over since, which gives it a `KEEP` of its own.
    fn expired(&mut self, job: JobId, stage: Stage) -> bool {
        let due = self.downloads.iter().any(|download| download.job == job && download.stage == stage);
        if due {
            self.remove(job);
        }
        due
    }
}

/// A drag of `items` began. Where drags can leave the window, a small selection starts
/// downloading now, to be complete by the time it does.
pub fn started(connection_id: String, bucket: String, items: Vec<RemoteItem>, cx: &mut App) {
    let selection = Rc::new(Selection { connection_id, bucket, items });
    let state = usable_state(&selection, cx);
    let ahead = cx.default_global::<DragOut>().started(selection.clone(), &state);
    // GPUI keeps its own answer (`can_start_external_drag`) to itself; only its Wayland
    // windows start file drags.
    if ahead && cx.compositor_name() == "Wayland" {
        download(&selection, Stage::Ahead, cx);
    }
}

/// The pointer left the window with the drag: the dragged files, when all of them are on disk.
/// Otherwise the drag stays as it is, and their download starts or carries on for a second try.
pub fn leaving(window: &mut Window, cx: &mut App) -> Option<ExternalDragPayload> {
    let selection = cx.default_global::<DragOut>().dragged.take()?;
    let state = usable_state(&selection, cx);
    match cx.default_global::<DragOut>().leaving(&selection, state) {
        Leaving::HandOver(job, files) => {
            TransfersModel::global(cx).update(cx, |model, cx| model.reveal(job, cx));
            window.remove_notification1::<ReadyNotice>(job, cx);
            discard_later(job, Stage::HandedOver, cx);
            return Some(ExternalDragPayload::Files(FileDragPaths::new(files)));
        }
        Leaving::Wait(job) => TransfersModel::global(cx).update(cx, |model, cx| model.reveal(job, cx)),
        Leaving::Download => {
            let (files, bytes) = drag_out::listed_size(&selection.items);
            if let Err(error) = drag_out::check_size(files, bytes) {
                window.push_notification(Notification::warning(error.message().to_owned()), cx);
                return None;
            }
            if !download(&selection, Stage::Wanted, cx) {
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
    let unwanted = cx.default_global::<DragOut>().ended();
    if !unwanted.is_empty() {
        TransfersModel::global(cx).update(cx, |model, cx| {
            for job in unwanted {
                model.discard(job, cx);
            }
        });
    }
}

/// A download shown in Transfers ended. A complete one is announced and kept for `KEEP`, to be
/// dragged out; any other left nothing to wait for.
pub fn finished(job: &JobSnapshot, window: &mut Window, cx: &mut App) {
    let complete = matches!(TransfersModel::global(cx).read(cx).drag_state(job.id), DragState::Ready(_));
    if !cx.default_global::<DragOut>().finished(job.id, complete) {
        return;
    }
    discard_later(job.id, Stage::Ready, cx);
    window.push_notification(
        Notification::success("Downloaded. Drag the same selection out of the window again to drop it.")
            .title(job.title.clone())
            .id1::<ReadyNotice>(job.id)
            .timeout(Some(READY_NOTICE_TIME)),
        cx,
    );
}

/// What the download a drag of `selection` can use has to offer; without one, nothing.
fn usable_state(selection: &Selection, cx: &mut App) -> DragState {
    let job = cx.default_global::<DragOut>().usable(selection).map(|download| download.job);
    job.map_or(DragState::Gone, |job| TransfersModel::global(cx).read(cx).drag_state(job))
}

/// Start downloading `selection` into the cache, listed in Transfers at once unless it is only
/// fetched ahead. `false` when its connection has no open session to download with.
fn download(selection: &Rc<Selection>, stage: Stage, cx: &mut App) -> bool {
    let cache = AppState::global(cx).read(cx).paths.drag_cache_dir();
    let (bucket, items) = (selection.bucket.clone(), selection.items.clone());
    let started = start_job_now(
        &selection.connection_id,
        move |transfers, session| {
            let job = transfers.drag_out(session, bucket, items, cache);
            if stage != Stage::Ahead {
                transfers.reveal(job);
            }
            job
        },
        cx,
    );
    let Some(job) = started else {
        return false;
    };
    cx.default_global::<DragOut>().downloads.push(Download { selection: selection.clone(), job, stage });
    true
}

/// Delete the files of a download that just came to `stage` after `KEEP`, unless it has moved
/// on by then.
fn discard_later(job: JobId, stage: Stage, cx: &mut App) {
    let model = TransfersModel::global(cx).downgrade();
    cx.spawn(async move |cx| {
        cx.background_executor().timer(KEEP).await;
        let _ = model.update(cx, |model, cx| {
            if cx.default_global::<DragOut>().expired(job, stage) {
                model.discard(job, cx);
            }
        });
    })
    .detach();
}

#[cfg(test)]
mod tests {
    use super::*;

    fn selection(key: &str) -> Rc<Selection> {
        // A listed folder has no size.
        let size = if key.ends_with('/') { 0 } else { 10 };
        let items = vec![RemoteItem { key: key.into(), size }];
        Rc::new(Selection { connection_id: "main".into(), bucket: "one".into(), items })
    }

    fn photo() -> Rc<Selection> {
        selection("photo.jpg")
    }

    fn files() -> Vec<(PathBuf, bool)> {
        vec![("/cache/photo.jpg".into(), false)]
    }

    fn ready() -> DragState {
        DragState::Ready(files())
    }

    /// The photo with download `job` in `stage`, no drag in progress.
    fn with_download(job: JobId, stage: Stage) -> DragOut {
        DragOut { dragged: None, downloads: vec![Download { selection: photo(), job, stage }] }
    }

    fn stage(state: &DragOut, job: JobId) -> Option<Stage> {
        state.downloads.iter().find(|download| download.job == job).map(|download| download.stage)
    }

    #[test]
    fn a_download_its_drag_never_needed_is_dropped_when_the_drag_ends() {
        let mut state = DragOut::default();
        assert!(state.started(photo(), &DragState::Gone), "a small selection downloads ahead");
        assert!(state.dragged == Some(photo()), "known when it leaves the window");
        state.downloads.push(Download { selection: photo(), job: 1, stage: Stage::Ahead });
        state.downloads.push(Download { selection: photo(), job: 2, stage: Stage::HandedOver });
        assert_eq!(state.ended(), [1], "files another application is copying stay");
        assert!(state.ended().is_empty(), "discarded once");
    }

    #[test]
    fn a_download_that_ends_after_its_drag_left_is_announced_and_deleted_once() {
        let mut state = with_download(1, Stage::Ahead);
        assert_eq!(state.leaving(&photo(), DragState::Downloading), Leaving::Wait(1));
        assert!(state.ended().is_empty(), "the user waits for it now");
        assert!(!state.started(photo(), &DragState::Downloading), "one download is enough");
        assert!(state.ended().is_empty());
        assert!(state.finished(1, true));
        assert!(!state.finished(1, true), "announced once, with one timer");
        assert!(state.expired(1, Stage::Ready));
        assert!(!state.expired(1, Stage::Ready), "deleted once");
    }

    #[test]
    fn a_download_handed_over_before_its_end_was_noticed_is_not_announced() {
        // The job ended, and the drag left before Transfers was polled again.
        for before in [Stage::Ahead, Stage::Wanted] {
            let mut state = with_download(1, before);
            assert_eq!(state.leaving(&photo(), ready()), Leaving::HandOver(1, files()));
            assert!(!state.finished(1, true), "nothing is left to drag out again");
            assert!(state.ended().is_empty());
            assert!(state.expired(1, Stage::HandedOver), "deleted all the same");
        }
    }

    #[test]
    fn files_handed_over_outlive_the_timer_of_their_wait() {
        let mut state = with_download(1, Stage::Ready);
        assert!(!state.started(photo(), &ready()), "the files are there");
        assert_eq!(state.leaving(&photo(), ready()), Leaving::HandOver(1, files()));
        assert!(!state.expired(1, Stage::Ready), "another application may still be copying");
        assert!(state.expired(1, Stage::HandedOver));
    }

    #[test]
    fn a_drag_that_ends_inside_the_window_leaves_ready_files_for_the_next_one() {
        let mut state = with_download(1, Stage::Ready);
        assert!(!state.started(photo(), &ready()));
        assert!(state.ended().is_empty());
        assert_eq!(state.leaving(&photo(), ready()), Leaving::HandOver(1, files()));
    }

    #[test]
    fn a_drag_whose_files_expire_under_it_downloads_them_again() {
        let mut state = with_download(1, Stage::Ready);
        state.started(photo(), &ready());
        assert!(state.expired(1, Stage::Ready));
        assert_eq!(state.leaving(&photo(), DragState::Gone), Leaving::Download);
    }

    #[test]
    fn a_wanted_download_that_was_cancelled_or_failed_is_forgotten() {
        let mut state = with_download(1, Stage::Wanted);
        assert!(!state.finished(1, false), "nothing to announce");
        assert_eq!(stage(&state, 1), None);

        // The same, noticed by the next drag before the job's end is reported.
        for leaves in [false, true] {
            let mut state = with_download(1, Stage::Wanted);
            if leaves {
                assert_eq!(state.leaving(&photo(), DragState::Gone), Leaving::Download);
            } else {
                assert!(state.started(photo(), &DragState::Gone));
            }
            state.downloads.push(Download { selection: photo(), job: 2, stage: Stage::Wanted });
            assert_eq!(state.leaving(&photo(), DragState::Downloading), Leaving::Wait(2), "not the dead one");
            assert!(!state.finished(1, false));
            assert!(state.finished(2, true), "the dead one's end is not taken for it");
        }
    }

    #[test]
    fn a_selection_handed_over_is_downloaded_afresh() {
        let mut state = with_download(1, Stage::HandedOver);
        assert!(state.started(photo(), &DragState::Gone));
        assert_eq!(state.leaving(&photo(), DragState::Gone), Leaving::Download);
        state.downloads.push(Download { selection: photo(), job: 2, stage: Stage::Wanted });
        assert!(state.finished(2, true));
        assert!(state.expired(1, Stage::HandedOver));
        assert_eq!(stage(&state, 2), Some(Stage::Ready), "the first one's timer deletes only its own files");
    }

    #[test]
    fn two_selections_never_get_each_others_files_or_timers() {
        let mut state = with_download(1, Stage::Ready);
        let folder = selection("photos/");
        assert!(!state.started(folder.clone(), &DragState::Gone), "what a folder holds is not known to be small");
        assert_eq!(state.leaving(&folder, DragState::Gone), Leaving::Download);
        state.downloads.push(Download { selection: folder, job: 2, stage: Stage::Wanted });
        assert!(state.finished(2, true));
        assert_eq!(state.leaving(&photo(), ready()), Leaving::HandOver(1, files()));
        assert!(!state.expired(1, Stage::Ready), "the folder is ready, the photo is being copied");
        assert!(state.expired(2, Stage::Ready));
        assert_eq!(stage(&state, 1), Some(Stage::HandedOver));
    }
}
