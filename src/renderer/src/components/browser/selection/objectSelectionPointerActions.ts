import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { selectedRowIdsForTab } from "../../../app/state/appCollectionState.js";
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
  latestRows: ObjectSelectionActionRunnerOptions["latestRows"];
  latestSelectedIndexAnchor: ObjectSelectionActionRunnerOptions["latestSelectedIndexAnchor"];
  latestVisibleRows: ObjectSelectionActionRunnerOptions["latestVisibleRows"];
}

export function createObjectSelectionPointerActions({
  applySelectedRows,
  applySelectedRowsByIds,
  focusActions,
  latestActiveTab,
  latestRows,
  latestSelectedIndexAnchor,
  latestVisibleRows,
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
    const selectedIndexAnchor = latestSelectedIndexAnchor();
    focusActions.setFocusedRowId(row.id);
    const nextRowIds = pointerSelectionRowIds({
      index,
      rows: latestRows(),
      row,
      selectedIndexAnchor,
      shiftKey: modifiers.shiftKey,
      toggleKey: modifiers.toggleKey,
      tab,
      visibleRows: latestVisibleRows(),
    });
    if (modifiers.toggleKey) {
      focusActions.setSelectedIndexAnchor(index);
    } else if (!modifiers.shiftKey || selectedIndexAnchor === undefined) {
      focusActions.setSelectedIndexAnchor(index);
    }
    await applySelectedRowsByIds(nextRowIds);
  }

  async function selectAllLoaded(): Promise<void> {
    const tab = latestActiveTab();
    const visibleRows = latestVisibleRows();
    if (!tab || visibleRows.length === 0) {
      return;
    }
    focusActions.setSelectedIndexAnchor(0);
    focusActions.setFocusedRowId(visibleRows[0]?.id);
    await applySelectedRows(visibleRows);
  }

  return {
    selectAllLoaded,
    selectRow,
  };
}

export function pointerSelectionRowIds({
  index,
  rows,
  row,
  selectedIndexAnchor,
  shiftKey,
  toggleKey,
  tab,
  visibleRows,
}: {
  index: number;
  rows: ObjectRow[];
  row: ObjectRow;
  selectedIndexAnchor?: number;
  shiftKey: boolean;
  toggleKey: boolean;
  tab: BrowseTabState;
  visibleRows: ObjectRow[];
}): string[] {
  const current = new Set(selectedRowIdsForTab(tab, rows));
  if (shiftKey && selectedIndexAnchor !== undefined) {
    for (const selected of rowRange(visibleRows, selectedIndexAnchor, index)) {
      current.add(selected.id);
    }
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
  return [...current];
}
