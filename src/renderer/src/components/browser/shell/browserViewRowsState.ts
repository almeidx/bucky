import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { selectedRowsForTab } from "../../../app/state/appCollectionState.js";
import { objectRowElementId } from "../object-table/objectTableRowPresentationModel.js";
import type { ObjectTableSortState } from "../object-table/objectTableTypes.js";
import { objectSelectionNavigationRowId } from "../selection/objectSelectionKeyboardFocus.js";
import {
  objectTableSortStateForView,
  visibleObjectTableRows,
} from "../object-table/objectTableViewModel.js";

export interface BrowserViewSelectionState {
  selectedRowIdSet: ReadonlySet<string>;
  selectedRows: ObjectRow[];
}

export interface BrowserViewRowsState extends BrowserViewSelectionState {
  activeRowElementId?: string;
  navigationRowId?: string;
  tableSort?: ObjectTableSortState;
  visibleRows: ObjectRow[];
}

export function browserViewSelectionStateForTab(
  activeTab: BrowseTabState | undefined,
  rows: ObjectRow[],
): BrowserViewSelectionState {
  const selectedRows = selectedRowsForTab(activeTab, rows);
  return { selectedRows, selectedRowIdSet: new Set(selectedRows.map((row) => row.id)) };
}

export function browserViewRowsStateForTab(
  activeTab: BrowseTabState | undefined,
  navigationRowId: string | undefined,
  rows: ObjectRow[],
  selection: BrowserViewSelectionState = browserViewSelectionStateForTab(activeTab, rows),
): BrowserViewRowsState {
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
    ...selection,
    tableSort: objectTableSortStateForView(tableState),
    visibleRows,
  };
}
