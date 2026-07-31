import type { BrowseTabState, ConnectionMetadata, ObjectRow } from "../../../../../shared/types.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";
import {
  activeConnectionForTab,
  browserStatusLocationForTab,
} from "./browserViewConnectionState.js";
import {
  browserEmptyRefreshLabel,
  browserEmptyStateModel,
  type BrowserEmptyStateModel,
  canRefreshBrowserEmptyState,
} from "./browserViewEmptyState.js";
import { browserViewRowsStateForTab } from "./browserViewRowsState.js";
import type { ObjectTableSortState } from "../object-table/objectTableTypes.js";

export interface BrowserViewModelOptions {
  activeTab?: BrowseTabState;
  connections: ConnectionMetadata[];
  focusedRowId?: string;
  page: ObjectPageState;
}

export interface BrowserViewModel {
  activeConnection?: ConnectionMetadata;
  activeRowElementId?: string;
  browserStatusLocation?: string;
  canRefreshEmptyState: boolean;
  emptyState: BrowserEmptyStateModel;
  emptyRefreshLabel: string;
  focusedVisibleRowId?: string;
  selectedRowIdSet: ReadonlySet<string>;
  selectedRows: ObjectRow[];
  tableSort?: ObjectTableSortState;
  visibleRows: ObjectRow[];
}

export function buildBrowserViewModel({
  activeTab,
  connections,
  focusedRowId,
  page,
}: BrowserViewModelOptions): BrowserViewModel {
  const activeConnection = activeConnectionForTab(connections, activeTab);
  const rowState = browserViewRowsStateForTab(activeTab, focusedRowId, page.rows);
  const browserStatusLocation = browserStatusLocationForTab(activeConnection, activeTab);

  return {
    activeConnection,
    activeRowElementId: rowState.activeRowElementId,
    browserStatusLocation,
    canRefreshEmptyState: canRefreshBrowserEmptyState(activeTab, page),
    emptyState: browserEmptyStateModel(activeTab, page, rowState.visibleRows.length),
    emptyRefreshLabel: browserEmptyRefreshLabel(page),
    focusedVisibleRowId: rowState.focusedVisibleRowId,
    selectedRowIdSet: rowState.selectedRowIdSet,
    selectedRows: rowState.selectedRows,
    tableSort: rowState.tableSort,
    visibleRows: rowState.visibleRows,
  };
}
