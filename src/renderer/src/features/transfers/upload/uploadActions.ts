import type { DragEvent } from "react";
import { formatCount } from "../../../../../shared/modelFormatting.js";
import type { LocalUploadEntry, UploadRequest } from "../../../../../shared/types.js";
import { buckyApi } from "../../../app/buckyApi.js";
import { userActionErrorMessage } from "../../../app/state/appErrorState.js";
import { onAppSessionReset } from "../../../state/appSession.js";
import { setDraggingUpload } from "../../../state/appUiStore.js";
import {
	type DialogSource,
	dialogSourceFromTab,
	isActiveDialogSource,
	isSameDialogSource,
} from "../../../state/dialogSources.js";
import { isSameUploadDialog, type UploadDialogState } from "../../../state/dialogState.js";
import { closeDialogIfSourceInactive, getDialogState, setDialog } from "../../../state/dialogStore.js";
import { setObjectPage, type ObjectPageState } from "../../../state/objectPageStore.js";
import { getRendererActiveTab } from "../../../state/rendererSnapshotStore.js";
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
		setObjectPage((current) => ({ ...current, status: failure }));
	}
}

export function handleUploadDragOver(event: DragEvent<HTMLElement>): void {
	if (!dialogSourceFromTab(getRendererActiveTab()) || !hasUploadDragPayload(event.dataTransfer.types)) {
		setDraggingUpload(false);
		return;
	}
	event.preventDefault();
	event.dataTransfer.dropEffect = "copy";
	setDraggingUpload(true);
}

export function handleUploadDragLeave(event: DragEvent<HTMLElement>): void {
	const { currentTarget, relatedTarget } = event;
	if (!(relatedTarget instanceof Node && currentTarget.contains(relatedTarget))) {
		setDraggingUpload(false);
	}
}

export function handleUploadDrop(event: DragEvent<HTMLElement>): void {
	setDraggingUpload(false);
	const source = dialogSourceFromTab(getRendererActiveTab());
	if (!source || !hasUploadDragPayload(event.dataTransfer.types)) {
		return;
	}
	event.preventDefault();
	void inspectDroppedUpload(Array.from(event.dataTransfer.files), Array.from(event.dataTransfer.items), source);
}

async function inspectDroppedUpload(files: File[], items: DataTransferItem[], source: DialogSource): Promise<void> {
	const request = beginUploadReview(source);
	let entries: LocalUploadEntry[];
	try {
		entries = await buckyApi().droppedFilePaths(files, items);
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

const STALE_UPLOAD_TARGET_STATUS = "Upload target changed. Choose the files or folders again to upload.";

function closeStaleUploadDialog(source: DialogSource): boolean {
	return closeDialogIfSourceInactive(
		source,
		(current) => current.kind === "upload" && isSameDialogSource(current.source, source),
		STALE_UPLOAD_TARGET_STATUS,
	);
}

function closeStaleUploadDialogFor(uploadDialog: UploadDialogState): boolean {
	return closeDialogIfSourceInactive(
		uploadDialog.source,
		(current) => isSameUploadDialog(current, uploadDialog),
		STALE_UPLOAD_TARGET_STATUS,
	);
}

const DROPPED_UPLOAD_NO_PATHS_STATUS = "Dropped items did not expose local paths for upload.";

function usableUploadEntries(entries: LocalUploadEntry[]): LocalUploadEntry[] {
	return entries.filter((entry) => entry.path.trim());
}

function uploadDialogState(entries: LocalUploadEntry[], source: DialogSource): UploadDialogState | undefined {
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

function uploadStartRequest(dialog: UploadDialogState): UploadRequest {
	return {
		connectionId: dialog.source.connectionId,
		bucket: dialog.source.bucket,
		prefix: dialog.prefix,
		paths: dialog.entries.map((entry) => entry.path),
		conflictPolicy: dialog.conflictPolicy,
	};
}

function uploadFileSelectionFailedObjectPage(current: ObjectPageState, error: unknown): ObjectPageState {
	return {
		...current,
		status: `Upload file selection failed: ${userActionErrorMessage(error)}`,
	};
}

function droppedUploadInspectionFailedObjectPage(current: ObjectPageState, error: unknown): ObjectPageState {
	return {
		...current,
		status: `Dropped upload inspection failed: ${userActionErrorMessage(error)}`,
	};
}

function droppedUploadNoPathsObjectPage(current: ObjectPageState): ObjectPageState {
	return {
		...current,
		status: DROPPED_UPLOAD_NO_PATHS_STATUS,
	};
}

const UPLOAD_QUEUED_STATUS = "Upload queued.";

function optimisticUploadLoadedRowsStatus(addedCount: number): string {
	if (addedCount <= 0) {
		return UPLOAD_QUEUED_STATUS;
	}
	return `Upload queued; added ${formatCount(addedCount)} loaded ${addedCount === 1 ? "row" : "rows"}.`;
}

function uploadQueuedObjectPage(current: ObjectPageState): ObjectPageState {
	return {
		...current,
		status: UPLOAD_QUEUED_STATUS,
	};
}

function optimisticUploadObjectPage(current: ObjectPageState, uploadDialog: UploadDialogState): ObjectPageState {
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

function hasUploadDragPayload(types: readonly string[]): boolean {
	return types.includes("Files");
}
