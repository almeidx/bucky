import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { selectedRowsForTab } from "../../../app/state/appCollectionState.js";
import { objectRowElementId } from "../object-table/objectTableRowPresentationModel.js";
import type { ObjectTableSortState } from "../object-table/objectTableTypes.js";
import { objectSelectionNavigationRowId } from "../selection/objectSelectionKeyboardFocus.js";
import {
  objectTableSortStateForView,
  visibleObjectTableRows,
} from "../object-table/objectTableViewModel.js";

export interface BrowserViewRowsState {
  activeRowElementId?: string;
  navigationRowId?: string;
  selectedRowIdSet: ReadonlySet<string>;
  selectedRows: ObjectRow[];
  tableSort?: ObjectTableSortState;
  visibleRows: ObjectRow[];
}

export function browserViewRowsStateForTab(
  activeTab: BrowseTabState | undefined,
  navigationRowId: string | undefined,
  rows: ObjectRow[],
): BrowserViewRowsState {
  const selectedRows = selectedRowsForTab(activeTab, rows);
  const selectedRowIdSet = new Set(selectedRows.map((row) => row.id));
  const tableState = activeTab
    ? { filterText: activeTab.filterText, sort: activeTab.sort }
    : undefined;
  const visibleRows = visibleObjectTableRows(rows, tableState);
  const resolvedNavigationRowId = activeTab
    ? objectSelectionNavigationRowId({
        focusedRowId: navigationRowId,
        visibleRows,
      })
    : undefined;

  return {
    activeRowElementId: resolvedNavigationRowId
      ? objectRowElementId(resolvedNavigationRowId)
      : undefined,
    navigationRowId: resolvedNavigationRowId,
    selectedRowIdSet,
    selectedRows,
    tableSort: objectTableSortStateForView(tableState),
    visibleRows,
  };
}
