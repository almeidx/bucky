import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { selectedRowsForTab } from "../../../app/state/appCollectionState.js";
import { objectRowElementId } from "../object-table/objectTableRowPresentationModel.js";
import type { ObjectTableSortState } from "../object-table/objectTableTypes.js";
import {
  objectTableSortStateForView,
  visibleObjectTableRows,
} from "../object-table/objectTableViewModel.js";

export interface BrowserViewRowsState {
  activeRowElementId?: string;
  focusedVisibleRowId?: string;
  selectedRowIdSet: ReadonlySet<string>;
  selectedRows: ObjectRow[];
  tableSort?: ObjectTableSortState;
  visibleRows: ObjectRow[];
}

export function browserViewRowsStateForTab(
  activeTab: BrowseTabState | undefined,
  focusedRowId: string | undefined,
  rows: ObjectRow[],
): BrowserViewRowsState {
  const selectedRows = selectedRowsForTab(activeTab, rows);
  const selectedRowIdSet = new Set(selectedRows.map((row) => row.id));
  const tableState = activeTab
    ? { filterText: activeTab.filterText, sort: activeTab.sort }
    : undefined;
  const visibleRows = visibleObjectTableRows(rows, tableState);
  const focusedVisibleRowId = focusedVisibleRowIdForRows(focusedRowId, visibleRows);

  return {
    activeRowElementId: focusedVisibleRowId ? objectRowElementId(focusedVisibleRowId) : undefined,
    focusedVisibleRowId,
    selectedRowIdSet,
    selectedRows,
    tableSort: objectTableSortStateForView(tableState),
    visibleRows,
  };
}

function focusedVisibleRowIdForRows(
  focusedRowId: string | undefined,
  rows: readonly Pick<ObjectRow, "id">[],
): string | undefined {
  return focusedRowId && rows.some((row) => row.id === focusedRowId) ? focusedRowId : undefined;
}
