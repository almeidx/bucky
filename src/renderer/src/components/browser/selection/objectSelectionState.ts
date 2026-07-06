import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { objectRowsForIds, uniqueStrings } from "../../../app/state/appCollectionState.js";

export interface SelectionPatch {
  selectedKeys: string[];
  selectedRowIds: string[];
}

export function selectedRowsForIds(rows: ObjectRow[], rowIds: string[]): ObjectRow[] {
  return objectRowsForIds(rows, rowIds);
}

export function selectionPatchForRowIds(rows: ObjectRow[], rowIds: string[]): SelectionPatch {
  const ids = uniqueStrings(rowIds);
  const nextSelection = selectedRowsForIds(rows, ids);
  return {
    selectedKeys: uniqueStrings(nextSelection.map((row) => row.key)),
    selectedRowIds: ids.filter((id) => nextSelection.some((row) => row.id === id)),
  };
}

export function tabHasSelection(tab: BrowseTabState): boolean {
  return tab.selectedKeys.length > 0 || (tab.selectedRowIds?.length ?? 0) > 0;
}
