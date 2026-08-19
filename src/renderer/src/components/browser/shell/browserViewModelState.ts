import {
  type BrowseTabState,
  type ConnectionMetadata,
  type ObjectRow,
} from "../../../../../shared/types.js";
import { type ObjectPageState } from "../../../state/objectPageStore.js";
import { type ObjectTableSortState } from "../object-table/objectTableTypes.js";
import {
  browserEmptyRefreshLabel,
  browserEmptyStateModel,
  type BrowserEmptyStateModel,
  canRefreshBrowserEmptyState,
} from "./browserViewEmptyState.js";
import { browserViewRowsStateForTab } from "./browserViewRowsState.js";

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

export function activeConnectionForTab(
  connections: readonly ConnectionMetadata[],
  activeTab?: Pick<BrowseTabState, "connectionId">,
): ConnectionMetadata | undefined {
  return connections.find((connection) => connection.id === activeTab?.connectionId);
}

export function browserStatusLocationForTab(
  activeConnection: ConnectionMetadata | undefined,
  activeTab?: Pick<BrowseTabState, "bucket">,
): string | undefined {
  if (!activeConnection) {
    return undefined;
  }
  const region = activeRegionForTab(activeConnection, activeTab);
  return `${activeConnection.displayName}${region ? ` · ${region}` : ""}`;
}

function activeRegionForTab(
  activeConnection: Pick<ConnectionMetadata, "bucketRegions" | "region">,
  activeTab?: Pick<BrowseTabState, "bucket">,
): string {
  return activeTab?.bucket
    ? (activeConnection.bucketRegions[activeTab.bucket] ?? activeConnection.region)
    : activeConnection.region;
}
