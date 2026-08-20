import { createDefaultTab } from "../../../../shared/modelDefaults.js";
import type { BrowseTabState, ConnectionId } from "../../../../shared/types.js";

export function connectionShellTabForSelection(
  currentTab: BrowseTabState | undefined,
  connectionId: ConnectionId,
): BrowseTabState {
  return {
    ...(currentTab ?? createDefaultTab()),
    connectionId,
    bucket: undefined,
    prefix: "",
    filterText: "",
    sort: undefined,
    selectedKeys: [],
    selectedRowIds: [],
    loaded: false,
    historyBack: [],
    historyForward: [],
  };
}

export function bucketRootTabForSelection(tab: BrowseTabState, bucket: string): BrowseTabState {
  return {
    ...tab,
    bucket,
    prefix: "",
    filterText: "",
    sort: undefined,
    selectedKeys: [],
    selectedRowIds: [],
    loaded: false,
    historyBack: [],
    historyForward: [],
  };
}

export function newBucketRootTab(connectionId: ConnectionId, bucket: string): BrowseTabState {
  return {
    ...createDefaultTab(),
    connectionId,
    bucket,
    prefix: "",
  };
}
