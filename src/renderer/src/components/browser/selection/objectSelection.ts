import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { objectTableRef } from "../../../app/focusTargets.js";
import { objectRowsForIds, selectedRowIdsForTab } from "../../../app/state/appCollectionState.js";
import { onAppSessionReset } from "../../../state/appSession.js";
import { closeContextMenus, showContextMenu } from "../../../state/contextMenuStore.js";
import { isActiveConnectionSelectionSource } from "../../../state/dialogSourceActiveGuards.js";
import { connectionSelectionSourceFromTab, dialogSourceFromTab } from "../../../state/dialogSourceFactories.js";
import type { ConnectionSelectionSource } from "../../../state/dialogSources.js";
import { setPreview } from "../../../state/objectDetailsStore.js";
import {
	getFocusedRowId,
	getNavigationRowId,
	getSelectionAnchorRowId,
	setFocusedRowId,
	setSelectionAnchorRowId,
} from "../../../state/objectListFocusStore.js";
import { getObjectPageRows } from "../../../state/objectPageStore.js";
import { getRendererActiveTab } from "../../../state/rendererSnapshotStore.js";
import { clearInspectorDetails, isPreviewOverlayOpen } from "../cleanup/browserCleanup.js";
import { loadInspector } from "../details/objectDetails.js";
import { openRow } from "../navigation/browserNavigation.js";
import { objectRowElementId } from "../object-table/objectTableRowPresentationModel.js";
import { getVisibleObjectRows } from "../shell/useBrowserViewModel.js";
import { updateViewState } from "../view-state/viewState.js";
import {
	isObjectSelectionKeyboardKey,
	keyboardRowIndex,
	objectSelectionKeyboardPlan,
	pointerSelectionPlan,
	selectionPatchForRowIds,
	tabHasSelection,
} from "./objectSelectionPlan.js";

const DEFAULT_OBJECT_SELECTION_PAGE_SIZE = 10;

// Selection writes are persisted one at a time, in the order the user made
// them. `intent` is the newest selection asked for, which may still be queued:
// later gestures build on it rather than on the tab state it has not reached
// yet. `committed` is the last selection the main process accepted.
interface SelectionMutations {
	committed?: {
		effectsApplied: boolean;
		rowIds: string[];
		source: ConnectionSelectionSource;
	};
	intent?: {
		rowIds: string[];
		source: ConnectionSelectionSource;
		version: number;
	};
	intentVersion: number;
	queue: Promise<void>;
}

function idleSelectionMutations(): SelectionMutations {
	return { intentVersion: 0, queue: Promise.resolve() };
}

let selectionMutations = idleSelectionMutations();

// Replaced rather than cleared, so a write still in flight when the session
// ends settles against the bookkeeping it started with.
onAppSessionReset(() => {
	selectionMutations = idleSelectionMutations();
});

export async function applySelectedRows(selectedRows: ObjectRow[]): Promise<boolean> {
	return applySelectedRowsByIds(selectedRows.map((row) => row.id));
}

export function applySelectedRowsByIds(rowIds: string[]): Promise<boolean> {
	return persistSelectedRowIds(rowIds, "Selection update failed").then(({ updated }) => updated);
}

export async function clearSelectedRows(): Promise<void> {
	const tab = getRendererActiveTab();
	if (!tab) {
		return;
	}
	const hasSelectionIntent = currentSelectionRowIds(tab, getObjectPageRows()).length > 0;
	if (!tabHasSelection(tab) && !hasSelectionIntent && !getFocusedRowId()) {
		return;
	}
	const persistedClear = tabHasSelection(tab) || hasSelectionIntent;
	if (persistedClear) {
		const result = await persistSelectedRowIds([], "Selection clear failed");
		if (!result.updated || !result.isLatest) {
			return;
		}
	}
	setSelectionAnchorRowId(undefined);
	setFocusedRowId(undefined);
	closeContextMenus();
	if (!persistedClear) {
		clearSelectionDetails();
	}
}

/** Selects from a row click: Shift extends from the anchor, Ctrl/Cmd toggles the row, a plain click replaces. */
export async function selectRow(
	row: ObjectRow,
	index: number,
	modifiers: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean },
): Promise<void> {
	const tab = getRendererActiveTab();
	if (!tab) {
		return;
	}
	const plan = pointerSelectionPlan({
		currentRowIds: currentSelectionRowIds(tab, getObjectPageRows()),
		focusedRowId: getFocusedRowId(),
		index,
		row,
		selectionAnchorRowId: getSelectionAnchorRowId(),
		shiftKey: modifiers.shiftKey,
		toggleKey: modifiers.ctrlKey || modifiers.metaKey,
		visibleRows: getVisibleObjectRows(),
	});
	setFocusedRowId(row.id);
	setSelectionAnchorRowId(plan.selectionAnchorRowId);
	await applySelectedRowsByIds(plan.rowIds);
}

export async function selectAllLoaded(): Promise<void> {
	const tab = getRendererActiveTab();
	const visibleRows = getVisibleObjectRows();
	if (!tab || visibleRows.length === 0) {
		return;
	}
	setSelectionAnchorRowId(visibleRows[0]?.id);
	setFocusedRowId(visibleRows[0]?.id);
	await applySelectedRows(visibleRows);
}

/** Opens the selection menu for a right-clicked row. */
export async function openRowContextMenu(
	row: ObjectRow,
	event: { clientX: number; clientY: number; preventDefault: () => void; stopPropagation: () => void },
): Promise<void> {
	event.preventDefault();
	event.stopPropagation();
	await openContextMenuForRow(row, event.clientX || 24, event.clientY || 24, row.id);
}

/**
 * Opens the selection menu at a point. A row outside the selection becomes the
 * selection first; a row inside it opens the menu for the whole selection.
 */
export async function openContextMenuForRow(row: ObjectRow, x: number, y: number, triggerId?: string): Promise<void> {
	const tab = getRendererActiveTab();
	if (!tab) {
		return;
	}
	setFocusedRowId(row.id);
	setSelectionAnchorRowId(row.id);
	const selectedRowIds = selectedRowIdsForTab(tab, getObjectPageRows());
	if (!selectedRowIds.includes(row.id)) {
		const updated = await applySelectedRows([row]);
		if (!updated) {
			return;
		}
	}
	const source = dialogSourceFromTab(tab);
	if (!source) {
		return;
	}
	const currentSelection = selectedRowIdsForTab(tab, getObjectPageRows());
	showContextMenu({
		x,
		y,
		source,
		...(triggerId ? { triggerId } : {}),
		rows: currentSelection.includes(row.id)
			? getVisibleObjectRows().filter((visibleRow) => currentSelection.includes(visibleRow.id))
			: [row],
	});
}

/** Index in the visible rows of the row keyboard commands act on. */
export function currentKeyboardRowIndex(tab: BrowseTabState): number | undefined {
	return keyboardRowIndex({
		focusedRowId: getFocusedRowId(),
		rows: getObjectPageRows(),
		selectionAnchorRowId: getSelectionAnchorRowId(),
		tab,
		visibleRows: getVisibleObjectRows(),
	});
}

export async function handleTableKeyDown(event: {
	key: string;
	shiftKey: boolean;
	preventDefault: () => void;
	stopPropagation: () => void;
}): Promise<void> {
	if (!isObjectSelectionKeyboardKey(event.key, event.shiftKey) || isPreviewOverlayOpen()) {
		return;
	}
	const plan = objectSelectionKeyboardPlan({
		activeTab: getRendererActiveTab(),
		focusedRowId: getFocusedRowId(),
		key: event.key,
		navigationRowId: getNavigationRowId(),
		pageSize:
			event.key === "PageDown" || event.key === "PageUp"
				? objectSelectionKeyboardPageSize()
				: DEFAULT_OBJECT_SELECTION_PAGE_SIZE,
		previewOverlayOpen: false,
		rows: getObjectPageRows(),
		selectionAnchorRowId: getSelectionAnchorRowId(),
		shiftKey: event.shiftKey,
		visibleRows: getVisibleObjectRows(),
	});
	if (plan.preventDefault) {
		event.preventDefault();
	}
	if (plan.stopPropagation) {
		event.stopPropagation();
	}
	switch (plan.kind) {
		case "clear-selection":
			await clearSelectedRows();
			return;
		case "open-context-menu": {
			const position = keyboardContextMenuPosition();
			// A mounted row gets a real contextmenu event, so its trigger opens and
			// owns the menu exactly as for a right click. A row that is not mounted
			// has no trigger; the menu opens from the store instead.
			if (!dispatchKeyboardContextMenu(plan.row, position)) {
				await openContextMenuForRow(plan.row, position.x, position.y);
			}
			return;
		}
		case "select-rows":
			setFocusedRowId(plan.focusedRow.id);
			setSelectionAnchorRowId(plan.selectionAnchorRowId);
			await applySelectedRows(plan.selectedRows);
			return;
		case "open-row":
			await openRow(plan.row);
			return;
		case "noop":
			return;
	}
}

/** Rows a PageUp/PageDown moves by: how many rendered rows fit below the sort header. */
function objectSelectionKeyboardPageSize(): number {
	const table = objectTableRef.current;
	if (!table) {
		return DEFAULT_OBJECT_SELECTION_PAGE_SIZE;
	}
	const sortSurface = table.firstElementChild;
	const renderedRows = Array.from(
		table.querySelectorAll<HTMLTableRowElement>(".object-table-grid tbody tr[data-index]"),
	);
	const rowHeights = renderedRows.map((row) => row.getBoundingClientRect().height).filter((height) => height > 0);
	const sortSurfaceHeight = sortSurface?.getBoundingClientRect().height ?? 0;
	const dataViewportHeight = table.clientHeight - sortSurfaceHeight;
	if (dataViewportHeight <= 0 || rowHeights.length === 0) {
		return DEFAULT_OBJECT_SELECTION_PAGE_SIZE;
	}
	const averageRowHeight = rowHeights.reduce((sum, height) => sum + height, 0) / rowHeights.length;
	return Math.max(1, Math.floor(dataViewportHeight / averageRowHeight));
}

function keyboardContextMenuPosition(): { x: number; y: number } {
	const bounds = objectTableRef.current?.getBoundingClientRect();
	return {
		x: Math.round((bounds?.left ?? 0) + 24),
		y: Math.round((bounds?.top ?? 0) + 48),
	};
}

function dispatchKeyboardContextMenu(row: ObjectRow, position: { x: number; y: number }): boolean {
	const trigger = document.getElementById(objectRowElementId(row.id));
	if (!trigger) {
		return false;
	}
	trigger.dispatchEvent(
		new MouseEvent("contextmenu", {
			bubbles: true,
			cancelable: true,
			clientX: position.x,
			clientY: position.y,
		}),
	);
	return true;
}

function currentSelectionRowIds(tab: BrowseTabState, rows: ObjectRow[]): string[] {
	const { intent } = selectionMutations;
	if (intent && isActiveConnectionSelectionSource(tab, intent.source)) {
		return [...intent.rowIds];
	}
	return selectedRowIdsForTab(tab, rows);
}

function persistSelectedRowIds(
	rowIds: string[],
	failureLabel: string,
): Promise<{ isLatest: boolean; updated: boolean }> {
	const source = connectionSelectionSourceFromTab(getRendererActiveTab());
	if (!source) {
		return Promise.resolve({ isLatest: false, updated: false });
	}
	const mutations = selectionMutations;
	const rows = getObjectPageRows();
	const patch = selectionPatchForRowIds(rows, rowIds);
	mutations.intentVersion += 1;
	const version = mutations.intentVersion;
	mutations.intent = { rowIds: patch.selectedRowIds, source, version };
	const settleIntent = (): void => {
		if (mutations.intent?.version === version) {
			mutations.intent = undefined;
		}
	};

	const mutation = mutations.queue.then(async () => {
		if (!isActiveConnectionSelectionSource(getRendererActiveTab(), source)) {
			settleIntent();
			return { isLatest: false, updated: false };
		}
		const updated = await updateViewState(patch, failureLabel);
		const isLatest = mutations.intent?.version === version;
		if (!updated) {
			// A newer selection failed after an older one was accepted without
			// showing its details: the accepted one is what the tab now holds.
			if (
				isLatest &&
				mutations.committed &&
				!mutations.committed.effectsApplied &&
				isActiveConnectionSelectionSource(getRendererActiveTab(), mutations.committed.source)
			) {
				applySelectionEffects(mutations.committed.rowIds, getObjectPageRows());
				mutations.committed.effectsApplied = true;
			}
			settleIntent();
			return { isLatest, updated: false };
		}
		mutations.committed = { effectsApplied: isLatest, rowIds: patch.selectedRowIds, source };
		if (isLatest) {
			applySelectionEffects(patch.selectedRowIds, rows);
		}
		settleIntent();
		return { isLatest, updated: true };
	});
	mutations.queue = mutation.then(
		() => undefined,
		() => undefined,
	);
	return mutation;
}

/** A single selected object shows its details; anything else leaves the inspector and preview empty. */
function applySelectionEffects(rowIds: string[], rows: ObjectRow[]): void {
	const selectedRows = objectRowsForIds(rows, rowIds);
	const singleSelection = selectedRows.length === 1 ? selectedRows[0] : undefined;
	if (singleSelection && singleSelection.type !== "prefix") {
		void loadInspector(singleSelection.key);
	} else {
		clearSelectionDetails();
	}
}

function clearSelectionDetails(): void {
	clearInspectorDetails();
	setPreview(undefined);
}
