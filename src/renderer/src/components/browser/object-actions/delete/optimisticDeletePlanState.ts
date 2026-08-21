import type { TabSelectionPatch } from "../tabSelectionPatch.js";
import type { BrowseTabState, ObjectRow } from "../../../../../../shared/types.js";
import {
  isRowDeletedByRequest,
  selectedRowIdsForTab,
  uniqueStrings,
} from "../../../../app/state/appCollectionState.js";
import { areStringArraysEqual } from "../../../../state/dialogValueComparisons.js";

export interface OptimisticDeletePlan {
  deletedKeySet: ReadonlySet<string>;
  removedRowIds: ReadonlySet<string>;
  selectionPatch?: TabSelectionPatch;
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
  const selectedIds = new Set(selectedRowIdsForTab(tab, rows));
  const remainingSelectedRows = rows.filter(
    (row) => selectedIds.has(row.id) && !isRowDeletedByRequest(row, deletedKeySet, prefixes),
  );
  const selectionPatch: TabSelectionPatch = {
    selectedKeys: uniqueStrings(remainingSelectedRows.map((row) => row.key)),
    selectedRowIds: remainingSelectedRows.map((row) => row.id),
  };
  const selectionChanged =
    !areStringArraysEqual(selectionPatch.selectedKeys, tab.selectedKeys) ||
    !areStringArraysEqual(selectionPatch.selectedRowIds, selectedRowIdsForTab(tab, rows));

  return {
    deletedKeySet,
    removedRowIds,
    selectionPatch: selectionChanged ? selectionPatch : undefined,
  };
}
