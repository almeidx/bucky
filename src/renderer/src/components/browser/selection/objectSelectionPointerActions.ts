import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import type {
  ObjectSelectionActionRunnerOptions,
  ObjectSelectionActions,
  PointerSelectionModifiers,
} from "./objectSelectionActionTypes.js";
import { rowRange } from "./objectSelectionRowRange.js";

export interface ObjectSelectionPointerActionOptions {
  applySelectedRows: ObjectSelectionActions["applySelectedRows"];
  applySelectedRowsByIds: ObjectSelectionActions["applySelectedRowsByIds"];
  focusActions: ObjectSelectionActionRunnerOptions["focusActions"];
  latestActiveTab: ObjectSelectionActionRunnerOptions["latestActiveTab"];
  latestFocusedRowId: ObjectSelectionActionRunnerOptions["latestFocusedRowId"];
  latestRows: ObjectSelectionActionRunnerOptions["latestRows"];
  latestSelectionAnchorRowId: ObjectSelectionActionRunnerOptions["latestSelectionAnchorRowId"];
  latestVisibleRows: ObjectSelectionActionRunnerOptions["latestVisibleRows"];
  currentSelectionRowIds(tab: BrowseTabState, rows: ObjectRow[]): string[];
}

export function createObjectSelectionPointerActions({
  applySelectedRows,
  applySelectedRowsByIds,
  focusActions,
  latestActiveTab,
  latestFocusedRowId,
  latestRows,
  latestSelectionAnchorRowId,
  latestVisibleRows,
  currentSelectionRowIds,
}: ObjectSelectionPointerActionOptions): Pick<
  ObjectSelectionActions,
  "selectAllLoaded" | "selectRow"
> {
  async function selectRow(
    row: ObjectRow,
    index: number,
    modifiers: PointerSelectionModifiers,
  ): Promise<void> {
    const tab = latestActiveTab();
    if (!tab) {
      return;
    }
    const rows = latestRows();
    const visibleRows = latestVisibleRows();
    const plan = pointerSelectionPlan({
      currentRowIds: currentSelectionRowIds(tab, rows),
      focusedRowId: latestFocusedRowId(),
      index,
      row,
      selectionAnchorRowId: latestSelectionAnchorRowId(),
      shiftKey: modifiers.shiftKey,
      toggleKey: modifiers.toggleKey,
      visibleRows,
    });
    focusActions.setFocusedRowId(row.id);
    focusActions.setSelectionAnchorRowId(plan.selectionAnchorRowId);
    await applySelectedRowsByIds(plan.rowIds);
  }

  async function selectAllLoaded(): Promise<void> {
    const tab = latestActiveTab();
    const visibleRows = latestVisibleRows();
    if (!tab || visibleRows.length === 0) {
      return;
    }
    focusActions.setSelectionAnchorRowId(visibleRows[0]?.id);
    focusActions.setFocusedRowId(visibleRows[0]?.id);
    await applySelectedRows(visibleRows);
  }

  return {
    selectAllLoaded,
    selectRow,
  };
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
