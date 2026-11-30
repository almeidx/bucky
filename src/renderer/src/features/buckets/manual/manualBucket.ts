import { loadBucketsWithVisibleBucket } from "../../../app/bucketList.js";
import { buckyApi } from "../../../app/buckyApi.js";
import { normalizeManualBucketName } from "../../../app/manualBucketInput.js";
import { uniqueStrings } from "../../../app/state/appCollectionState.js";
import { userActionErrorMessage } from "../../../app/state/appErrorState.js";
import { setBucketListNotice } from "../../../state/bucketListStore.js";
import {
	connectionDialogSourceFromTab,
	isActiveConnectionDialogSource,
	isActiveConnectionDialogSourceInState,
} from "../../../state/dialogSources.js";
import type { ManualBucketDialogOrigin } from "../../../state/dialogState.js";
import { getDialogState, setDialog } from "../../../state/dialogStore.js";
import { setObjectPage } from "../../../state/objectPageStore.js";
import {
	applyConfigSnapshot,
	getRendererActiveTab,
	getRendererSnapshot,
} from "../../../state/rendererSnapshotStore.js";
import { chooseBucket } from "../../sidebar/sidebarNavigation.js";

export function openManualBucketDialog(origin: ManualBucketDialogOrigin = "sidebar"): void {
	const source = connectionDialogSourceFromTab(getRendererActiveTab());
	if (source) {
		setDialog({ kind: "manual-bucket", bucket: "", origin, source });
	}
}

export async function saveManualBucket(openAfterSave = false): Promise<void> {
	const dialog = getDialogState();
	if (dialog.kind !== "manual-bucket") {
		return;
	}
	const source = dialog.source;
	const connection = getRendererSnapshot()?.config.connections.find((item) => item.id === source.connectionId);
	if (!connection || !isActiveConnectionDialogSource(getRendererActiveTab(), source)) {
		closeStaleManualBucketDialog();
		return;
	}
	const bucket = normalizeManualBucketName(dialog.bucket);
	if (!bucket) {
		return;
	}
	try {
		if (!connection.pinnedBuckets.includes(bucket)) {
			const next = await buckyApi().updateConnection({
				id: connection.id,
				pinnedBuckets: uniqueStrings([...connection.pinnedBuckets, bucket]),
			});
			applyConfigSnapshot(next);
			if (!isActiveConnectionDialogSourceInState(next.state, source)) {
				closeStaleManualBucketDialog();
				return;
			}
		}
		await loadBucketsWithVisibleBucket(connection.id, bucket, { source });
		if (!isActiveConnectionDialogSource(getRendererActiveTab(), source)) {
			closeStaleManualBucketDialog();
			return;
		}
	} catch (error) {
		const failure = `Manual bucket save failed: ${userActionErrorMessage(error)}`;
		setDialog((current) => (current.kind === "manual-bucket" ? { ...current, error: failure } : current));
		setObjectPage((current) => ({ ...current, status: failure }));
		return;
	}
	if (openAfterSave) {
		try {
			await chooseBucket(bucket);
		} finally {
			setDialog({ kind: "none" });
			focusAfterManualBucketDialogClose("workspace");
		}
	} else {
		setObjectPage((current) => ({ ...current, status: `Pinned bucket ${bucket} for this connection.` }));
		setDialog({ kind: "none" });
		focusAfterManualBucketDialogClose("opener");
	}
}

function closeStaleManualBucketDialog(): void {
	setDialog({ kind: "none" });
	focusAfterManualBucketDialogClose("opener");
	setBucketListNotice(undefined);
	setObjectPage((current) => ({
		...current,
		status: "Manual bucket context changed. Open the bucket dialog again to continue.",
	}));
}

/** The sidebar control that opens the manual bucket dialog, or the sidebar trigger while the sidebar is closed. */
export function manualBucketDialogOpener(): HTMLElement | null {
	return (
		document.querySelector<HTMLElement>("[data-manual-bucket-dialog-opener]") ??
		document.querySelector<HTMLElement>("[data-slot='sidebar-trigger']")
	);
}

const MANUAL_BUCKET_FOCUS_MAX_FRAMES = 120;
const MANUAL_BUCKET_FOCUS_SETTLED_FRAMES = 8;

// Not expressible as the dialog's declared `final` focus (`ManualBucketDialog.tsx`), which covers
// dismissal: a save sends focus to the object list or to the sidebar opener whatever opened the dialog.
// The closing dialog keeps its content mounted for a while and then returns focus itself, so this waits
// for the content to go and re-focuses the target until it has kept focus for the settled frame count.
function focusAfterManualBucketDialogClose(target: "opener" | "workspace"): void {
	const focusTarget =
		target === "workspace"
			? (document.querySelector<HTMLElement>("[aria-label='Object list']") ??
				document.querySelector<HTMLElement>("#workspace-path") ??
				document.querySelector<HTMLElement>("[data-slot='sidebar-trigger']"))
			: manualBucketDialogOpener();
	if (!focusTarget) {
		return;
	}

	const restoreFocus = (attempt = 0, settledFrames = 0): void => {
		window.requestAnimationFrame(() => {
			// A pending restoration belongs to this workspace, even if another one
			// mounts before the dialog's focus handoff has settled.
			if (!focusTarget.isConnected) {
				return;
			}
			const dialogOpen = document.querySelector("[data-slot='dialog-content']");
			if (!dialogOpen) {
				if (document.activeElement !== focusTarget) {
					focusTarget.focus({ preventScroll: true });
				}
				const nextSettledFrames = document.activeElement === focusTarget ? settledFrames + 1 : 0;
				if (nextSettledFrames >= MANUAL_BUCKET_FOCUS_SETTLED_FRAMES) {
					return;
				}
				if (attempt < MANUAL_BUCKET_FOCUS_MAX_FRAMES) {
					restoreFocus(attempt + 1, nextSettledFrames);
				}
				return;
			}
			if (attempt < MANUAL_BUCKET_FOCUS_MAX_FRAMES) {
				restoreFocus(attempt + 1);
			}
		});
	};

	restoreFocus();
}
