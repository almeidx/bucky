import type {
  AppState,
  BrowseTabState,
  ConnectionId,
  RendererSnapshot,
  TabId,
} from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

const connectionId = "connection-1" as ConnectionId;
export const archiveConnectionId = "connection-archive" as ConnectionId;
export const tabId = "tab-1" as TabId;

export function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "api/",
    filterText: "schema",
    selectedKeys: ["api/schema.json"],
    selectedRowIds: ["object:api/schema.json"],
    loaded: true,
    historyBack: [{ bucket: "example-backups", prefix: "" }],
    historyForward: [{ bucket: "example-backups", prefix: "archive/" }],
    ...overrides,
  };
}

export function appState(tabs: BrowseTabState[]): AppState {
  return {
    schemaVersion: 1,
    activeTabId: tabs[0]?.id,
    tabs,
    layout: {
      diagnosticsOpen: false,
      inspectorOpen: true,
      transferDrawerOpen: true,
    },
    recentReports: [],
  };
}

export function rendererSnapshot(state: AppState): RendererSnapshot {
  return {
    config: {
      schemaVersion: 1,
      rowSoftCeiling: 250_000,
      alwaysAskDownloadDirectory: false,
      verboseLogging: false,
      connections: [],
    },
    state,
    capabilities: {
      keyringAvailable: true,
      importAwsReadable: false,
      importRcloneReadable: false,
      desktopIntegration: "electron-shell",
      warnings: [],
    },
    diagnostics: [],
    transfers: [],
  };
}

export function objectPage(): ObjectPageState {
  return {
    rows: [
      {
        id: "object:api/schema.json",
        type: "object",
        key: "api/schema.json",
        displayName: "schema.json",
      },
    ],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
  };
}
