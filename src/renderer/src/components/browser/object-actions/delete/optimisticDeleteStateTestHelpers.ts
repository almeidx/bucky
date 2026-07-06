import type {
  AppState,
  BrowseTabState,
  ConnectionId,
  HeadObjectDetails,
  ObjectRow,
  TabId,
} from "../../../../../../shared/types.js";
import type { ObjectPageState } from "../../../../state/objectPageStore.js";

export const optimisticDeleteConnectionId = "connection-1" as ConnectionId;
export const optimisticDeleteTabId = "tab-1" as TabId;

export const deletedRow: ObjectRow = {
  id: "object:api/schema.json",
  type: "object",
  key: "api/schema.json",
  displayName: "schema.json",
  size: 128,
};

export const keptRow: ObjectRow = {
  id: "object:api/readme.md",
  type: "object",
  key: "api/readme.md",
  displayName: "readme.md",
  size: 256,
};

export const deletedPrefixRow: ObjectRow = {
  id: "prefix:logs/",
  type: "prefix",
  key: "logs/",
  displayName: "logs/",
};

export const deletedPrefixChildRow: ObjectRow = {
  id: "object:logs/2026-06-21.json",
  type: "object",
  key: "logs/2026-06-21.json",
  displayName: "2026-06-21.json",
  size: 512,
};

export function objectPage(rows: ObjectRow[]): ObjectPageState {
  return {
    rows,
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
  };
}

export function browseTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: optimisticDeleteTabId,
    connectionId: optimisticDeleteConnectionId,
    bucket: "example-backups",
    prefix: "api/",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: true,
    historyBack: [],
    historyForward: [],
    ...overrides,
  };
}

export function appState(tabs: BrowseTabState[]): AppState {
  return {
    schemaVersion: 1,
    activeTabId: tabs[0]!.id,
    tabs,
    layout: {
      diagnosticsOpen: false,
      inspectorOpen: true,
      transferDrawerOpen: true,
    },
    recentReports: [],
  };
}

export function headDetails(key: string): HeadObjectDetails {
  return {
    bucket: "example-backups",
    key,
    escapedKey: key,
    s3Uri: `s3://example-backups/${key}`,
    contentType: "application/json",
    etag: "etag",
    metadata: {},
    tags: {},
  };
}
