import type { DragEvent } from "react";
import { formatCount } from "../../../../shared/modelFormatting.js";
import type { LocalUploadEntry, UploadRequest } from "../../../../shared/types.js";
import { buckyApi } from "../../app/buckyApi.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { onAppSessionReset } from "../../state/appSession.js";
import { setDraggingUpload } from "../../state/appUiStore.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { isSameDialogSource } from "../../state/dialogSourceBaseComparisons.js";
import { isSameUploadDialog } from "../../state/dialogSourceComparisons.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { DialogSource } from "../../state/dialogSources.js";
import { getDialogState, setDialog, type UploadDialogState } from "../../state/dialogStore.js";
import { setObjectPage, type ObjectPageState } from "../../state/objectPageStore.js";
import { getRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import { optimisticUploadRows, uploadDestinationCollisions } from "./uploadPathHelpers.js";

// Picker and drop inspections for the same tab can overlap; only the review
// requested last may open the upload dialog.
interface UploadReviewRequest {
	id: number;
	source: DialogSource;
}

let latestUploadReviewId = 0;

// Reviews still in flight when the session resets must not open a dialog in the next one.
onAppSessionReset(() => {
	latestUploadReviewId += 1;
});

function beginUploadReview(source: DialogSource): UploadReviewRequest {
	latestUploadReviewId += 1;
	return { id: latestUploadReviewId, source };
}

function isSupersededOrStale(request: UploadReviewRequest): boolean {
	return request.id !== latestUploadReviewId || closeStaleUploadDialog(request.source);
}

/**
 * Opens the upload dialog for `entries` (default: ask with the file picker)
 * targeting `source` (default: the active tab's location).
 */
export async function requestUpload(
	entries?: LocalUploadEntry[],
	source = dialogSourceFromTab(getRendererActiveTab()),
): Promise<void> {
	if (source) {
		await reviewUpload(beginUploadReview(source), entries);
	}
}

async function reviewUpload(request: UploadReviewRequest, entries?: LocalUploadEntry[]): Promise<void> {
	let selectedEntries = entries;
	if (!selectedEntries) {
		try {
			selectedEntries = await buckyApi().chooseUploadPaths();
		} catch (error) {
			if (!isSupersededOrStale(request)) {
				setObjectPage((current) => uploadFileSelectionFailedObjectPage(current, error));
			}
			return;
		}
	}
	if (isSupersededOrStale(request)) {
		return;
	}
	const uploadDialog = uploadDialogState(selectedEntries, request.source);
	if (uploadDialog) {
		setDialog(uploadDialog);
	}
}

/** Starts the upload configured in the open upload dialog and shows its rows in the listing right away. */
export async function confirmUpload(): Promise<void> {
	const dialog = getDialogState();
	if (dialog.kind !== "upload") {
		return;
	}
	if (closeStaleUploadDialog(dialog.source)) {
		return;
	}
	if (uploadDestinationCollisions(dialog.entries, dialog.prefix).length > 0) {
		return;
	}
	try {
		await buckyApi().startUpload(uploadStartRequest(dialog));
		setDialog((current) => (isSameUploadDialog(current, dialog) ? { kind: "none" } : current));
		setObjectPage(
			isActiveDialogSource(getRendererActiveTab(), dialog.source)
				? (current) => optimisticUploadObjectPage(current, dialog)
				: uploadQueuedObjectPage,
		);
	} catch (error) {
		if (closeStaleUploadDialogFor(dialog)) {
			return;
		}
		const failure = `Upload start failed: ${userActionErrorMessage(error)}`;
		setDialog((current) => (isSameUploadDialog(current, dialog) ? { ...current, error: failure } : current));
		setObjectPage((current) => uploadStartFailedObjectPage(current, error));
	}
}

export function handleUploadDragOver(event: DragEvent<HTMLElement>): void {
	const plan = uploadDragOverPlan({
		hasUploadTarget: Boolean(dialogSourceFromTab(getRendererActiveTab())),
		types: event.dataTransfer.types,
	});
	if (plan.kind !== "show-drag-feedback") {
		setDraggingUpload(false);
		return;
	}
	event.preventDefault();
	event.dataTransfer.dropEffect = plan.dropEffect;
	setDraggingUpload(true);
}

export function handleUploadDragLeave(event: DragEvent<HTMLElement>): void {
	if (uploadDragLeavePlan(event.currentTarget, event.relatedTarget).kind === "clear-drag-feedback") {
		setDraggingUpload(false);
	}
}

export function handleUploadDrop(event: DragEvent<HTMLElement>): void {
	setDraggingUpload(false);
	const source = dialogSourceFromTab(getRendererActiveTab());
	const plan = uploadDropPlan({
		dataTransfer: event.dataTransfer,
		hasUploadTarget: Boolean(source),
	});
	if (plan.kind !== "inspect-dropped-paths" || !source) {
		return;
	}
	event.preventDefault();
	void inspectDroppedUpload(plan.payload, source);
}

async function inspectDroppedUpload(payload: UploadDropPayload, source: DialogSource): Promise<void> {
	const request = beginUploadReview(source);
	let entries: LocalUploadEntry[];
	try {
		entries = await buckyApi().droppedFilePaths(payload.files, payload.items);
	} catch (error) {
		if (!isSupersededOrStale(request)) {
			setObjectPage((current) => droppedUploadInspectionFailedObjectPage(current, error));
		}
		return;
	}
	if (isSupersededOrStale(request)) {
		return;
	}
	if (entries.length === 0) {
		setObjectPage(droppedUploadNoPathsObjectPage);
		return;
	}
	await reviewUpload(request, entries);
}

// Stale guards: an upload targets the tab location it was requested for. Once
// the active tab no longer shows that location, the dialog closes and the
// object page says why instead of uploading into a view the user has left.

export const STALE_UPLOAD_TARGET_STATUS = "Upload target changed. Choose the files or folders again to upload.";

function closeStaleUploadDialog(source: DialogSource): boolean {
	if (isActiveDialogSource(getRendererActiveTab(), source)) {
		return false;
	}
	setDialog((current) =>
		current.kind === "upload" && isSameDialogSource(current.source, source) ? { kind: "none" } : current,
	);
	setObjectPage(staleUploadTargetObjectPage);
	return true;
}

function closeStaleUploadDialogFor(uploadDialog: UploadDialogState): boolean {
	if (isActiveDialogSource(getRendererActiveTab(), uploadDialog.source)) {
		return false;
	}
	setDialog((current) => (isSameUploadDialog(current, uploadDialog) ? { kind: "none" } : current));
	setObjectPage(staleUploadTargetObjectPage);
	return true;
}

function staleUploadTargetObjectPage(current: ObjectPageState): ObjectPageState {
	return { ...current, status: STALE_UPLOAD_TARGET_STATUS };
}

// Request state: the dialog a selection opens and the request it starts.

export const DROPPED_UPLOAD_NO_PATHS_STATUS = "Dropped items did not expose local paths for upload.";

export function usableUploadEntries(entries: LocalUploadEntry[]): LocalUploadEntry[] {
	return entries.filter((entry) => entry.path.trim());
}

export function uploadDialogState(entries: LocalUploadEntry[], source: DialogSource): UploadDialogState | undefined {
	const usableEntries = usableUploadEntries(entries);
	if (usableEntries.length === 0) {
		return undefined;
	}
	return {
		kind: "upload",
		entries: usableEntries,
		source,
		prefix: source.prefix,
		conflictPolicy: "overwrite",
	};
}

export function uploadStartRequest(dialog: UploadDialogState): UploadRequest {
	return {
		connectionId: dialog.source.connectionId,
		bucket: dialog.source.bucket,
		prefix: dialog.prefix,
		paths: dialog.entries.map((entry) => entry.path),
		conflictPolicy: dialog.conflictPolicy,
	};
}

export function uploadFileSelectionFailedObjectPage(current: ObjectPageState, error: unknown): ObjectPageState {
	return {
		...current,
		status: `Upload file selection failed: ${userActionErrorMessage(error)}`,
	};
}

export function uploadStartFailedObjectPage(current: ObjectPageState, error: unknown): ObjectPageState {
	return {
		...current,
		status: `Upload start failed: ${userActionErrorMessage(error)}`,
	};
}

export function droppedUploadInspectionFailedObjectPage(current: ObjectPageState, error: unknown): ObjectPageState {
	return {
		...current,
		status: `Dropped upload inspection failed: ${userActionErrorMessage(error)}`,
	};
}

export function droppedUploadNoPathsObjectPage(current: ObjectPageState): ObjectPageState {
	return {
		...current,
		status: DROPPED_UPLOAD_NO_PATHS_STATUS,
	};
}

// Optimistic rows: a queued upload shows up in the loaded listing before the next refresh.

export const UPLOAD_QUEUED_STATUS = "Upload queued.";

export function optimisticUploadLoadedRowsStatus(addedCount: number): string {
	if (addedCount <= 0) {
		return UPLOAD_QUEUED_STATUS;
	}
	return `Upload queued; added ${formatCount(addedCount)} loaded ${addedCount === 1 ? "row" : "rows"}.`;
}

export function uploadQueuedObjectPage(current: ObjectPageState): ObjectPageState {
	return {
		...current,
		status: UPLOAD_QUEUED_STATUS,
	};
}

export function optimisticUploadObjectPage(current: ObjectPageState, uploadDialog: UploadDialogState): ObjectPageState {
	const uploadedRows = optimisticUploadRows(uploadDialog.entries, uploadDialog.prefix);
	if (uploadedRows.length === 0) {
		return uploadQueuedObjectPage(current);
	}
	const existingIds = new Set(current.rows.map((row) => row.id));
	const newRows = uploadedRows.filter((row) => !existingIds.has(row.id));
	return {
		...current,
		rows: [...current.rows, ...newRows],
		status: optimisticUploadLoadedRowsStatus(newRows.length),
	};
}

// Drag and drop: what a drag event over the workspace should do.

export interface UploadDropPayload {
	files: File[];
	items: DataTransferItem[];
}

export interface UploadDropDataTransfer {
	files: ArrayLike<File> | Iterable<File>;
	items?: ArrayLike<DataTransferItem> | Iterable<DataTransferItem> | null;
}

export type UploadDragOverPlan =
	| { kind: "noop"; preventDefault: false }
	| { dropEffect: "copy"; kind: "show-drag-feedback"; preventDefault: true };

export type UploadDragLeavePlan = { kind: "clear-drag-feedback" } | { kind: "noop" };

export type UploadDropPlan =
	| { kind: "noop"; preventDefault: false }
	| { kind: "inspect-dropped-paths"; payload: UploadDropPayload; preventDefault: true };

export function hasUploadDragPayload(types: readonly string[]): boolean {
	return types.includes("Files");
}

export function uploadDragOverPlan({
	hasUploadTarget,
	types,
}: {
	hasUploadTarget: boolean;
	types: readonly string[];
}): UploadDragOverPlan {
	return hasUploadTarget && hasUploadDragPayload(types)
		? { dropEffect: "copy", kind: "show-drag-feedback", preventDefault: true }
		: { kind: "noop", preventDefault: false };
}

export function isUploadDragLeaveInside(currentTarget: EventTarget | null, relatedTarget: EventTarget | null): boolean {
	return currentTarget instanceof Node && relatedTarget instanceof Node && currentTarget.contains(relatedTarget);
}

export function uploadDragLeavePlan(
	currentTarget: EventTarget | null,
	relatedTarget: EventTarget | null,
): UploadDragLeavePlan {
	return isUploadDragLeaveInside(currentTarget, relatedTarget) ? { kind: "noop" } : { kind: "clear-drag-feedback" };
}

export function droppedUploadPayload(dataTransfer: UploadDropDataTransfer): UploadDropPayload {
	return {
		files: Array.from(dataTransfer.files),
		items: dataTransfer.items ? Array.from(dataTransfer.items) : [],
	};
}

export function uploadDropPlan({
	dataTransfer,
	hasUploadTarget,
}: {
	dataTransfer: UploadDropDataTransfer & { types: readonly string[] };
	hasUploadTarget: boolean;
}): UploadDropPlan {
	return hasUploadTarget && hasUploadDragPayload(dataTransfer.types)
		? {
				kind: "inspect-dropped-paths",
				payload: droppedUploadPayload(dataTransfer),
				preventDefault: true,
			}
		: { kind: "noop", preventDefault: false };
}
