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

  return {
    activeRowElementId: activeRowElementIdForRows(focusedRowId, visibleRows),
    selectedRowIdSet,
    selectedRows,
    tableSort: objectTableSortStateForView(tableState),
    visibleRows,
  };
}

function activeRowElementIdForRows(
  focusedRowId: string | undefined,
  rows: readonly Pick<ObjectRow, "id">[],
): string | undefined {
  return focusedRowId && rows.some((row) => row.id === focusedRowId)
    ? objectRowElementId(focusedRowId)
    : undefined;
}
