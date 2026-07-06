import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { selectedRowIdsForTab } from "../../../app/state/appCollectionState.js";
import { rowRange } from "./objectSelectionRowRange.js";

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
