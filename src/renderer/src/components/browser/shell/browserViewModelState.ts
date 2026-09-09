import type { BrowseTabState, ConnectionMetadata, ObjectRow } from "../../../../../shared/types.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";
import type { ObjectTableSortState } from "../object-table/objectTableTypes.js";
import {
  browserEmptyRefreshLabel,
  browserEmptyStateModel,
  type BrowserEmptyStateModel,
  canRefreshBrowserEmptyState,
} from "./browserViewEmptyState.js";
import { browserViewRowsStateForTab, type BrowserViewRowsState } from "./browserViewRowsState.js";

export interface BrowserViewModelOptions {
  activeTab?: BrowseTabState;
  connections: ConnectionMetadata[];
  navigationRowId?: string;
  page: ObjectPageState;
}

export interface BrowserViewModel {
  activeConnection?: ConnectionMetadata;
  activeRowElementId?: string;
  browserStatusLocation?: string;
  canRefreshEmptyState: boolean;
  emptyState: BrowserEmptyStateModel;
  emptyRefreshLabel: string;
  navigationRowId?: string;
  selectedRowIdSet: ReadonlySet<string>;
  selectedRows: ObjectRow[];
  tableSort?: ObjectTableSortState;
  visibleRows: ObjectRow[];
}

export function buildBrowserViewModel(
  { activeTab, connections, navigationRowId, page }: BrowserViewModelOptions,
  rowState: BrowserViewRowsState = browserViewRowsStateForTab(
    activeTab,
    navigationRowId,
    page.rows,
  ),
): BrowserViewModel {
  const activeConnection = activeConnectionForTab(connections, activeTab);
  const browserStatusLocation = browserStatusLocationForTab(activeConnection, activeTab);

  return {
    activeConnection,
    activeRowElementId: rowState.activeRowElementId,
    browserStatusLocation,
    canRefreshEmptyState: canRefreshBrowserEmptyState(activeTab, page),
    emptyState: browserEmptyStateModel(activeTab, page, rowState.visibleRows.length),
    emptyRefreshLabel: browserEmptyRefreshLabel(page),
    navigationRowId: rowState.navigationRowId,
    selectedRowIdSet: rowState.selectedRowIdSet,
    selectedRows: rowState.selectedRows,
    tableSort: rowState.tableSort,
    visibleRows: rowState.visibleRows,
  };
}

function activeConnectionForTab(
  connections: readonly ConnectionMetadata[],
  activeTab?: Pick<BrowseTabState, "connectionId">,
): ConnectionMetadata | undefined {
  return connections.find((connection) => connection.id === activeTab?.connectionId);
}

function browserStatusLocationForTab(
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
