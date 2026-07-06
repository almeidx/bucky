import type {
  AppState,
  BrowseTabState,
  ConnectionId,
  DirectJumpResult,
  ListPrefixResult,
  ObjectRow,
  TabId,
} from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

export const connectionId = "connection-1" as ConnectionId;
export const tabId = "tab-1" as TabId;

export function tab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: true,
    historyBack: [],
    historyForward: [],
    ...overrides,
  };
}

export function appState(activeTab: BrowseTabState): AppState {
  return {
    schemaVersion: 1,
    activeTabId: activeTab.id,
    tabs: [activeTab],
    layout: {
      inspectorOpen: false,
      transferDrawerOpen: false,
      diagnosticsOpen: false,
    },
    recentReports: [],
  };
}

export function bucketSwitchResult(): DirectJumpResult {
  return {
    bucket: "logs",
    prefix: "",
    treatedAs: "prefix",
    rows: listResult(),
  };
}

export function objectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
  };
}

function listResult(): ListPrefixResult {
  return {
    bucket: "logs",
    prefix: "",
    rows: [objectRow()],
    isTruncated: false,
    loadedCount: 1,
    statusMessage: "End of prefix.",
  };
}

function objectRow(): ObjectRow {
  return {
    id: "object:manifest.json",
    type: "object",
    key: "manifest.json",
    displayName: "manifest.json",
  };
}
