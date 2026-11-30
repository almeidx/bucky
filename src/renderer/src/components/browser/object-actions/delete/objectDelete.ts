import { formatCount } from "../../../../../../shared/modelFormatting.js";
import { isBucketVersioningVisible } from "../../../../../../shared/modelIntegrity.js";
import { deleteConfirmationPlan } from "../../../../../../shared/modelPlans.js";
import type {
	AppState,
	BrowseTabState,
	DeleteVersioningStatus,
	HeadObjectDetails,
	ObjectRow,
} from "../../../../../../shared/types.js";
import { buckyApi } from "../../../../app/buckyApi.js";
import {
	isObjectKeyDeletedByRequest,
	isRowDeletedByRequest,
	selectedRowIdsForTab,
	uniqueStrings,
} from "../../../../app/state/appCollectionState.js";
import { userActionErrorMessage } from "../../../../app/state/appErrorState.js";
import { closeContextMenus } from "../../../../state/contextMenuStore.js";
import { isSameDeleteDialog } from "../../../../state/dialogObjectComparisons.js";
import type { ConfirmDeleteDialogState } from "../../../../state/dialogObjectState.js";
import { isActiveDialogSource } from "../../../../state/dialogSourceActiveGuards.js";
import { dialogSourceFromTab } from "../../../../state/dialogSourceFactories.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import { isActiveDialogSourceInState } from "../../../../state/dialogSourceStateGuards.js";
import { type DialogState, getDialogState, setDialog } from "../../../../state/dialogStore.js";
import { areStringArraysEqual } from "../../../../state/dialogValueComparisons.js";
import { setInspector } from "../../../../state/objectDetailsStore.js";
import { setFocusedRowId, setSelectedIndexAnchor } from "../../../../state/objectListFocusStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../../../state/objectPageStore.js";
import { getActiveObjectSelection } from "../../../../state/objectSelectionStoreSelectors.js";
import { applyTabState, getRendererActiveTab, setRendererSnapshot } from "../../../../state/rendererSnapshotStore.js";
import { clearDeletedPreviewState } from "../../preview/objectPreview.js";

interface ObjectDeleteRequest {
	keys: string[];
	prefixes: string[];
}

interface TabSelectionPatch {
	selectedKeys: string[];
	selectedRowIds: string[];
}

interface OptimisticDeletePlan {
	deletedKeySet: ReadonlySet<string>;
	removedRowIds: ReadonlySet<string>;
	selectionPatch?: TabSelectionPatch;
}

// Never rewound, not even when the app session resets: a versioning lookup or
// delete start still in flight from an ended session must not match the dialog
// of an attempt made in the next one.
let nextDeleteAttemptId = 0;

/**
 * Opens the delete confirmation for `rows` (default: the active selection) at
 * once, then fills in whether the bucket is versioned when the lookup returns.
 */
export async function requestDelete(rows?: ObjectRow[], source?: DialogSource): Promise<void> {
	const selection = getActiveObjectSelection();
	const capturedRows = (rows ?? selection.selectedRows).map((row) => ({ ...row }));
	const capturedSource = source ? { ...source } : dialogSourceFromTab(selection.activeTab);
	if (!capturedSource) {
		return;
	}
	const request = objectDeleteRequestForRows(capturedRows);
	if (!request) {
		return;
	}
	const attemptId = ++nextDeleteAttemptId;
	setDialog(confirmDeleteDialogState(capturedSource, request, capturedRows, attemptId, "checking"));
	let versioningStatus: DeleteVersioningStatus;
	try {
		const status = await buckyApi().bucketVersioning(capturedSource.connectionId, capturedSource.bucket);
		versioningStatus = isBucketVersioningVisible(status) ? "versioned" : "unversioned";
	} catch {
		// A failed lookup must not block the dialog; it warns that versioning is unknown instead.
		versioningStatus = "unknown";
	}
	if (closeStaleDeleteDialog(capturedSource, attemptId)) {
		return;
	}
	setDialog((current) => updateDeleteDialogVersioning(current, attemptId, versioningStatus));
}

/** Queues the delete described by the open confirmation and removes its rows from the loaded page. */
export async function confirmDelete(): Promise<void> {
	const dialog = getDialogState();
	if (dialog.kind !== "confirm-delete") {
		return;
	}
	const { attemptId, keys, prefixes, source } = dialog;
	if (closeStaleDeleteDialog(source, attemptId)) {
		return;
	}
	if (dialog.plan.level === "typed" && dialog.typed !== dialog.plan.typedValue) {
		return;
	}
	setDeleteDialogError(attemptId, undefined);
	try {
		await buckyApi().startDelete({
			connectionId: source.connectionId,
			bucket: source.bucket,
			keys,
			prefixes,
		});
		if (closeStaleDeleteDialog(source, attemptId)) {
			return;
		}
		const cleanup = applyOptimisticDelete(source, keys, prefixes);
		closeDeleteDialog(attemptId);
		await cleanup;
	} catch (error) {
		if (closeStaleDeleteDialog(source, attemptId)) {
			return;
		}
		setDeleteDialogError(attemptId, `Delete start failed: ${userActionErrorMessage(error)}`);
	}
}

/** True when the tab left the location the attempt was opened from; the attempt's dialog, if still open, is closed. */
function closeStaleDeleteDialog(source: DialogSource, attemptId: number): boolean {
	if (isActiveDialogSource(getRendererActiveTab(), source)) {
		return false;
	}
	if (isSameDeleteDialog(getDialogState(), attemptId)) {
		closeDeleteDialog(attemptId);
		setObjectPage((current) => ({
			...current,
			status: "Delete location changed. Reopen the delete request from the current location.",
		}));
	}
	return true;
}

function closeDeleteDialog(attemptId: number): void {
	setDialog((current) => (isSameDeleteDialog(current, attemptId) ? { kind: "none" } : current));
}

function setDeleteDialogError(attemptId: number, error: string | undefined): void {
	setDialog((current) =>
		current.kind === "confirm-delete" && current.attemptId === attemptId ? { ...current, error } : current,
	);
}

async function applyOptimisticDelete(source: DialogSource, keys: string[], prefixes: string[]): Promise<void> {
	const tab = getRendererActiveTab();
	if (!tab || !isActiveDialogSource(tab, source)) {
		return;
	}
	const { deletedKeySet, removedRowIds, selectionPatch } = buildOptimisticDeletePlan(
		tab,
		getObjectPage().rows,
		keys,
		prefixes,
	);

	setObjectPage((current) => optimisticDeleteObjectPage(current, deletedKeySet, prefixes));
	setFocusedRowId((current) => (current && removedRowIds.has(current) ? undefined : current));
	setSelectedIndexAnchor(undefined);
	closeContextMenus();
	setInspector((current) => optimisticDeleteInspectorDetails(current, deletedKeySet, prefixes));
	clearDeletedPreviewState(deletedKeySet, prefixes);
	if (selectionPatch) {
		await persistSelectionWithoutDeletedRows(source, tab, selectionPatch);
	}
}

async function persistSelectionWithoutDeletedRows(
	source: DialogSource,
	tab: BrowseTabState,
	selectionPatch: TabSelectionPatch,
): Promise<void> {
	setRendererSnapshot((snapshot) =>
		snapshot ? { ...snapshot, state: patchTabSelectionInState(snapshot.state, tab.id, selectionPatch) } : snapshot,
	);
	try {
		const state = await buckyApi().updateTab({ ...tab, ...selectionPatch });
		if (isActiveDialogSource(getRendererActiveTab(), source) && isActiveDialogSourceInState(state, source)) {
			applyTabState(state);
		}
	} catch (error) {
		if (isActiveDialogSource(getRendererActiveTab(), source)) {
			setObjectPage((current) => ({
				...current,
				status: `Delete queued, but selection cleanup failed: ${userActionErrorMessage(error)}`,
			}));
		}
	}
}

export function objectDeleteRequestForRows(rows: readonly ObjectRow[]): ObjectDeleteRequest | undefined {
	const keys = rows.filter((row) => row.type !== "prefix").map((row) => row.key);
	const prefixes = rows.filter((row) => row.type === "prefix").map((row) => row.key);
	return keys.length > 0 || prefixes.length > 0 ? { keys, prefixes } : undefined;
}

export function confirmDeleteDialogState(
	source: DialogSource,
	request: ObjectDeleteRequest,
	rows: ObjectRow[],
	attemptId: number,
	versioningStatus: DeleteVersioningStatus,
): ConfirmDeleteDialogState {
	return {
		kind: "confirm-delete",
		attemptId,
		keys: request.keys,
		prefixes: request.prefixes,
		rows,
		source,
		plan: deleteConfirmationPlan({
			keys: request.keys,
			prefixes: request.prefixes,
			bucket: source.bucket,
			rows,
			versioningStatus,
		}),
		typed: "",
		versioningStatus,
	};
}

function updateDeleteDialogVersioning(
	current: DialogState,
	attemptId: number,
	versioningStatus: DeleteVersioningStatus,
): DialogState {
	if (current.kind !== "confirm-delete" || current.attemptId !== attemptId) {
		return current;
	}
	return {
		...current,
		plan: deleteConfirmationPlan({
			bucket: current.source.bucket,
			keys: current.keys,
			prefixes: current.prefixes,
			rows: current.rows,
			versioningStatus,
		}),
		versioningStatus,
	};
}

export function buildOptimisticDeletePlan(
	tab: BrowseTabState,
	rows: ObjectRow[],
	keys: string[],
	prefixes: string[],
): OptimisticDeletePlan {
	const deletedKeySet = new Set(keys);
	const removedRows = rows.filter((row) => isRowDeletedByRequest(row, deletedKeySet, prefixes));
	const removedRowIds = new Set(removedRows.map((row) => row.id));
	const selectedRowIds = selectedRowIdsForTab(tab, rows);
	const selectedIds = new Set(selectedRowIds);
	const remainingSelectedRows = rows.filter(
		(row) => selectedIds.has(row.id) && !isRowDeletedByRequest(row, deletedKeySet, prefixes),
	);
	const selectionPatch: TabSelectionPatch = {
		selectedKeys: uniqueStrings(remainingSelectedRows.map((row) => row.key)),
		selectedRowIds: remainingSelectedRows.map((row) => row.id),
	};
	const selectionChanged =
		!areStringArraysEqual(selectionPatch.selectedKeys, tab.selectedKeys) ||
		!areStringArraysEqual(selectionPatch.selectedRowIds, selectedRowIds);

	return {
		deletedKeySet,
		removedRowIds,
		selectionPatch: selectionChanged ? selectionPatch : undefined,
	};
}

export function optimisticDeleteInspectorDetails(
	current: HeadObjectDetails | undefined,
	deletedKeySet: ReadonlySet<string>,
	prefixes: readonly string[],
): HeadObjectDetails | undefined {
	return current && isObjectKeyDeletedByRequest(current.key, deletedKeySet, prefixes) ? undefined : current;
}

export function optimisticDeleteObjectPage(
	current: ObjectPageState,
	deletedKeySet: ReadonlySet<string>,
	prefixes: readonly string[],
): ObjectPageState {
	const rows = current.rows.filter((row) => !isRowDeletedByRequest(row, deletedKeySet, prefixes));
	const removedCount = current.rows.length - rows.length;
	if (removedCount === 0) {
		return current;
	}

	return {
		...current,
		rows,
		status: optimisticDeleteLoadedRowsStatus(removedCount),
	};
}

export function optimisticDeleteLoadedRowsStatus(removedCount: number): string {
	return `Delete queued; removed ${formatCount(removedCount)} loaded ${removedCount === 1 ? "row" : "rows"}.`;
}

export function patchTabSelectionInState(
	state: AppState,
	tabIdToPatch: BrowseTabState["id"],
	patch: TabSelectionPatch,
): AppState {
	return {
		...state,
		tabs: state.tabs.map((item) => (item.id === tabIdToPatch ? { ...item, ...patch } : item)),
	};
}
