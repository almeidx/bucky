import type {
  AppState,
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  TabId,
} from "../../../../shared/types.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

export const connectionId = "connection-1" as ConnectionId;
export const sourceTabId = "tab-source" as TabId;

export function source(): ConnectionDialogSource {
  return {
    tabId: sourceTabId,
    connectionId,
  };
}

export function bucket(name: string): BucketSummary {
  return {
    name,
    status: "verified",
    manuallyPinned: false,
  };
}

export function tab({
  id,
  connectionId: nextConnectionId,
  bucket: nextBucket,
}: {
  id: TabId;
  connectionId?: ConnectionId;
  bucket?: string;
}): BrowseTabState {
  return {
    id,
    connectionId: nextConnectionId,
    bucket: nextBucket,
    prefix: "",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: false,
    historyBack: [],
    historyForward: [],
  };
}

export function stateWith(tabs: BrowseTabState[], activeTabId: TabId): AppState {
  return {
    schemaVersion: 1,
    activeTabId,
    tabs,
    layout: {
      inspectorOpen: true,
      transferDrawerOpen: true,
      diagnosticsOpen: false,
    },
    recentReports: [],
  };
}

export function objectPage(): ObjectPageState {
  return {
    rows: [
      {
        id: "object:logs/manifest.json",
        type: "object",
        key: "logs/manifest.json",
        displayName: "manifest.json",
      },
    ],
    isTruncated: false,
    loading: true,
    status: "Loading...",
    fullyLoaded: false,
  };
}
