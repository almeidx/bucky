import type {
  AppState,
  BrowseTabState,
  ConnectionId,
  RendererSnapshot,
  TabId,
} from "../../../../shared/types.js";
import type { ConnectionSelectionSource } from "../../state/dialogSources.js";

export const connectionId = "connection-1" as ConnectionId;
export const fallbackConnectionId = "connection-2" as ConnectionId;
export const tabId = "tab-1" as TabId;
export const inactiveTabId = "tab-2" as TabId;

export function tab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "logs/",
    filterText: "report",
    sort: { column: "name", direction: "asc", complete: true },
    selectedKeys: ["logs/report.txt"],
    selectedRowIds: ["object:logs/report.txt"],
    loaded: true,
    historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
    historyForward: [{ connectionId, bucket: "example-backups", prefix: "archive/" }],
    ...overrides,
  };
}

export function source(
  overrides: Partial<ConnectionSelectionSource> = {},
): ConnectionSelectionSource {
  return {
    tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "logs/",
    ...overrides,
  };
}

export function connection(id = connectionId): RendererSnapshot["config"]["connections"][number] {
  return {
    acceptedHttpWarning: true,
    acceptedTlsWarning: false,
    addressing: "virtual",
    bucketRegions: {},
    createdAt: "2026-06-06T00:00:00.000Z",
    displayName: id === connectionId ? "AWS" : "Archive",
    endpoint: "https://s3.amazonaws.com",
    id,
    maskedAccessKeyId: "AKIA...TEST",
    pinnedBuckets: [],
    provider: "aws-s3",
    region: "us-east-1",
    secretStorage: "keyring",
    skipTlsVerify: false,
    status: "verified",
    updatedAt: "2026-06-06T00:00:00.000Z",
  };
}

export function appState(): AppState {
  return {
    activeTabId: tabId,
    layout: {
      diagnosticsOpen: false,
      inspectorOpen: true,
      transferDrawerOpen: false,
    },
    recentReports: [],
    schemaVersion: 1,
    tabs: [tab(), tab({ id: inactiveTabId, prefix: "inactive/" })],
  };
}
