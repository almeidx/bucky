import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { objectRowsForIds, selectedRowIdsForTab, uniqueStrings } from "../../../app/state/appCollectionState.js";

interface SelectionPatch {
	selectedKeys: string[];
	selectedRowIds: string[];
}

export function selectionPatchForRowIds(rows: ObjectRow[], rowIds: string[]): SelectionPatch {
	const ids = uniqueStrings(rowIds);
	const nextSelection = objectRowsForIds(rows, ids);
	return {
		selectedKeys: uniqueStrings(nextSelection.map((row) => row.key)),
		selectedRowIds: ids.filter((id) => nextSelection.some((row) => row.id === id)),
	};
}

export function tabHasSelection(tab: BrowseTabState): boolean {
	return tab.selectedKeys.length > 0 || (tab.selectedRowIds?.length ?? 0) > 0;
}

export function clampedVisibleRowIndex(index: number, visibleRows: ObjectRow[]): number {
	return Math.min(Math.max(index, 0), visibleRows.length - 1);
}

function validRowIndex(index: number | undefined, visibleRows: ObjectRow[]): index is number {
	return index !== undefined && index >= 0 && index < visibleRows.length;
}

function rowRange(rows: ObjectRow[], firstIndex: number, secondIndex: number): ObjectRow[] {
	const [start, end] = [firstIndex, secondIndex].sort((left, right) => left - right) as [number, number];
	return rows.slice(start, end + 1);
}

export function pointerSelectionPlan({
	currentRowIds,
	focusedRowId,
	index,
	row,
	selectionAnchorRowId,
	shiftKey,
	toggleKey,
	visibleRows,
}: {
	currentRowIds: string[];
	focusedRowId?: string;
	index: number;
	row: ObjectRow;
	selectionAnchorRowId?: string;
	shiftKey: boolean;
	toggleKey: boolean;
	visibleRows: ObjectRow[];
}): { rowIds: string[]; selectionAnchorRowId: string } {
	const current = new Set(currentRowIds);
	if (shiftKey) {
		const anchorIndex = pointerRangeAnchorIndex({
			current,
			focusedRowId,
			index,
			selectionAnchorRowId,
			visibleRows,
		});
		return {
			rowIds: rowRange(visibleRows, anchorIndex, index).map((selected) => selected.id),
			selectionAnchorRowId: visibleRows[anchorIndex]?.id ?? row.id,
		};
	} else if (toggleKey) {
		if (current.has(row.id)) {
			current.delete(row.id);
		} else {
			current.add(row.id);
		}
	} else {
		current.clear();
		current.add(row.id);
	}
	return { rowIds: [...current], selectionAnchorRowId: row.id };
}

function pointerRangeAnchorIndex({
	current,
	focusedRowId,
	index,
	selectionAnchorRowId,
	visibleRows,
}: {
	current: ReadonlySet<string>;
	focusedRowId?: string;
	index: number;
	selectionAnchorRowId?: string;
	visibleRows: ObjectRow[];
}): number {
	for (const rowId of [selectionAnchorRowId, focusedRowId]) {
		const anchorIndex = rowId ? visibleRows.findIndex((row) => row.id === rowId) : -1;
		if (anchorIndex >= 0) {
			return anchorIndex;
		}
	}
	const restoredIndex = visibleRows.findIndex((visibleRow) => current.has(visibleRow.id));
	return restoredIndex >= 0 ? restoredIndex : index;
}

export function objectSelectionNavigationRowId({
	focusedRowId,
	visibleRows,
}: {
	focusedRowId?: string;
	visibleRows: ObjectRow[];
}): string | undefined {
	if (focusedRowId && visibleRows.some((row) => row.id === focusedRowId)) {
		return focusedRowId;
	}
	return visibleRows[0]?.id;
}

interface KeyboardFocusInputs {
	focusedRowId?: string;
	rows: ObjectRow[];
	selectionAnchorRowId?: string;
	tab: BrowseTabState;
	visibleRows: ObjectRow[];
}

/** The visible row keyboard commands act on: the focused row, else the selection anchor, else the first selected row. */
export function keyboardRowIndex({
	focusedRowId,
	rows,
	selectionAnchorRowId,
	tab,
	visibleRows,
}: KeyboardFocusInputs): number | undefined {
	const focusedIndex = focusedRowId ? visibleRows.findIndex((row) => row.id === focusedRowId) : -1;
	if (focusedIndex >= 0) {
		return focusedIndex;
	}
	const anchorIndex = selectionAnchorRowId ? visibleRows.findIndex((row) => row.id === selectionAnchorRowId) : -1;
	if (validRowIndex(anchorIndex, visibleRows)) {
		return anchorIndex;
	}
	const selected = new Set(selectedRowIdsForTab(tab, rows));
	const selectedIndex = visibleRows.findIndex((row) => selected.has(row.id));
	return selectedIndex >= 0 ? selectedIndex : undefined;
}

export function keyboardFocusRow(inputs: KeyboardFocusInputs): ObjectRow | undefined {
	const index = keyboardRowIndex(inputs);
	return index === undefined ? undefined : inputs.visibleRows[index];
}

export type ObjectSelectionKeyboardPlan =
	| { kind: "noop"; preventDefault: false; stopPropagation: false }
	| { kind: "clear-selection"; preventDefault: true; stopPropagation: true }
	| {
			kind: "open-context-menu";
			index: number;
			preventDefault: true;
			row: ObjectRow;
			stopPropagation: false;
	  }
	| {
			focusedRow: ObjectRow;
			kind: "select-rows";
			preventDefault: true;
			selectionAnchorRowId: string;
			selectedRows: ObjectRow[];
			stopPropagation: false;
	  }
	| {
			kind: "open-row";
			preventDefault: true;
			row: ObjectRow;
			stopPropagation: false;
	  };

export interface ObjectSelectionKeyboardPlanOptions {
	activeTab?: BrowseTabState;
	focusedRowId?: string;
	key: string;
	navigationRowId?: string;
	pageSize: number;
	previewOverlayOpen: boolean;
	rows: ObjectRow[];
	selectionAnchorRowId?: string;
	shiftKey: boolean;
	visibleRows: ObjectRow[];
}

function noopKeyboardPlan(): ObjectSelectionKeyboardPlan {
	return { kind: "noop", preventDefault: false, stopPropagation: false };
}

export function isObjectSelectionKeyboardKey(key: string, shiftKey: boolean): boolean {
	return key === "Escape" || key === "Enter" || isKeyboardContextMenuKey(key, shiftKey) || isKeyboardNavigationKey(key);
}

export function isKeyboardContextMenuKey(key: string, shiftKey: boolean): boolean {
	return key === "ContextMenu" || (shiftKey && key === "F10");
}

export function isKeyboardNavigationKey(key: string): boolean {
	return ["ArrowDown", "ArrowUp", "End", "Home", "PageDown", "PageUp"].includes(key);
}

export function objectSelectionKeyboardPlan(options: ObjectSelectionKeyboardPlanOptions): ObjectSelectionKeyboardPlan {
	const { key, previewOverlayOpen, shiftKey } = options;
	if (previewOverlayOpen) {
		return noopKeyboardPlan();
	}
	if (key === "Escape") {
		return { kind: "clear-selection", preventDefault: true, stopPropagation: true };
	}
	if (isKeyboardContextMenuKey(key, shiftKey)) {
		return objectSelectionContextMenuKeyboardPlan(options);
	}
	if (isKeyboardNavigationKey(key)) {
		return objectSelectionNavigationKeyboardPlan(options);
	}
	if (key === "Enter") {
		return objectSelectionRowOpenKeyboardPlan(options);
	}
	return noopKeyboardPlan();
}

export function objectSelectionContextMenuKeyboardPlan({
	activeTab,
	focusedRowId,
	rows,
	selectionAnchorRowId,
	visibleRows,
}: ObjectSelectionKeyboardPlanOptions): ObjectSelectionKeyboardPlan {
	if (!activeTab || visibleRows.length === 0) {
		return noopKeyboardPlan();
	}
	const index =
		keyboardRowIndex({
			focusedRowId,
			rows,
			selectionAnchorRowId,
			tab: activeTab,
			visibleRows,
		}) ?? 0;
	const row = visibleRows[index];
	return row
		? { kind: "open-context-menu", index, preventDefault: true, row, stopPropagation: false }
		: noopKeyboardPlan();
}

export function objectSelectionRowOpenKeyboardPlan({
	activeTab,
	focusedRowId,
	rows,
	selectionAnchorRowId,
	visibleRows,
}: ObjectSelectionKeyboardPlanOptions): ObjectSelectionKeyboardPlan {
	if (!activeTab || visibleRows.length === 0) {
		return noopKeyboardPlan();
	}
	const row = keyboardFocusRow({
		focusedRowId,
		rows,
		selectionAnchorRowId,
		tab: activeTab,
		visibleRows,
	});
	return row ? { kind: "open-row", preventDefault: true, row, stopPropagation: false } : noopKeyboardPlan();
}

export function objectSelectionNavigationKeyboardPlan({
	activeTab,
	focusedRowId,
	key,
	navigationRowId,
	pageSize,
	selectionAnchorRowId,
	shiftKey,
	visibleRows,
}: ObjectSelectionKeyboardPlanOptions): ObjectSelectionKeyboardPlan {
	if (!activeTab || visibleRows.length === 0 || !isKeyboardNavigationKey(key)) {
		return noopKeyboardPlan();
	}
	const resolvedNavigationRowId = objectSelectionNavigationRowId({
		focusedRowId: navigationRowId ?? focusedRowId,
		visibleRows,
	});
	const currentIndex = resolvedNavigationRowId
		? visibleRows.findIndex((row) => row.id === resolvedNavigationRowId)
		: undefined;
	const nextIndex = keyboardNavigationTargetIndex({
		currentIndex,
		key,
		pageSize,
		visibleRows,
	});
	const nextRow = visibleRows[nextIndex];
	if (!nextRow) {
		return noopKeyboardPlan();
	}
	const storedAnchorIndex = selectionAnchorRowId ? visibleRows.findIndex((row) => row.id === selectionAnchorRowId) : -1;
	const anchor =
		shiftKey && validRowIndex(storedAnchorIndex, visibleRows) ? storedAnchorIndex : (currentIndex ?? nextIndex);
	const anchorRow = visibleRows[shiftKey ? anchor : nextIndex];
	if (!anchorRow) {
		return noopKeyboardPlan();
	}
	return {
		focusedRow: nextRow,
		kind: "select-rows",
		preventDefault: true,
		selectionAnchorRowId: anchorRow.id,
		selectedRows: shiftKey ? rowRange(visibleRows, anchor, nextIndex) : [nextRow],
		stopPropagation: false,
	};
}

function keyboardNavigationTargetIndex({
	currentIndex,
	key,
	pageSize,
	visibleRows,
}: {
	currentIndex?: number;
	key: string;
	pageSize: number;
	visibleRows: ObjectRow[];
}): number {
	const lastIndex = visibleRows.length - 1;
	const pageStep = Math.max(1, Math.floor(pageSize));

	if (key === "Home") {
		return 0;
	}
	if (key === "End") {
		return lastIndex;
	}
	if (key === "PageDown") {
		return clampedVisibleRowIndex(currentIndex === undefined ? 0 : currentIndex + pageStep, visibleRows);
	}
	if (key === "PageUp") {
		return clampedVisibleRowIndex(currentIndex === undefined ? lastIndex : currentIndex - pageStep, visibleRows);
	}

	const direction = key === "ArrowDown" ? 1 : -1;
	const baseIndex = currentIndex ?? (direction > 0 ? -1 : visibleRows.length);
	return clampedVisibleRowIndex(baseIndex + direction, visibleRows);
}
