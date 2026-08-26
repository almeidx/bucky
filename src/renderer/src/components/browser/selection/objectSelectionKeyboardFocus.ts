import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { selectedRowIdsForTab } from "../../../app/state/appCollectionState.js";
import { validRowIndex } from "./objectSelectionRowRange.js";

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

export function currentKeyboardRowIndex({
  focusedRowId,
  rows,
  selectedIndexAnchor,
  tab,
  visibleRows,
}: {
  focusedRowId?: string;
  rows: ObjectRow[];
  selectedIndexAnchor?: number;
  tab: BrowseTabState;
  visibleRows: ObjectRow[];
}): number | undefined {
  const focusedIndex = focusedRowId ? visibleRows.findIndex((row) => row.id === focusedRowId) : -1;
  if (focusedIndex >= 0) {
    return focusedIndex;
  }
  if (validRowIndex(selectedIndexAnchor, visibleRows)) {
    return selectedIndexAnchor;
  }
  const selected = new Set(selectedRowIdsForTab(tab, rows));
  const selectedIndex = visibleRows.findIndex((row) => selected.has(row.id));
  return selectedIndex >= 0 ? selectedIndex : undefined;
}

export function rowAtKeyboardFocus({
  focusedRowId,
  rows,
  selectedIndexAnchor,
  tab,
  visibleRows,
}: {
  focusedRowId?: string;
  rows: ObjectRow[];
  selectedIndexAnchor?: number;
  tab: BrowseTabState;
  visibleRows: ObjectRow[];
}): ObjectRow | undefined {
  const index = currentKeyboardRowIndex({
    focusedRowId,
    rows,
    selectedIndexAnchor,
    tab,
    visibleRows,
  });
  return index === undefined ? undefined : visibleRows[index];
}
