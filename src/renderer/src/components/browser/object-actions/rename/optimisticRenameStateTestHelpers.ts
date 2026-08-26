import type {
  AppState,
  BrowseTabState,
  ConnectionId,
  HeadObjectDetails,
  ObjectRow,
  RenamePlan,
  TabId,
} from "../../../../../../shared/types.js";
import type { RenameDialogState } from "../../../../state/dialogStore.js";
import type { ObjectPageState } from "../../../../state/objectPageStore.js";

const connectionId = "connection-1" as ConnectionId;
export const tabId = "tab-1" as TabId;
export const source = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "api/",
};

export const row: ObjectRow = {
  id: "object:api/schema.json",
  type: "object",
  key: "api/schema.json",
  displayName: "schema.json",
  size: 128,
};

export const siblingRow: ObjectRow = {
  id: "object:api/readme.md",
  type: "object",
  key: "api/readme.md",
  displayName: "readme.md",
  size: 256,
};

export const destinationRow: ObjectRow = {
  id: "object:api/renamed.json",
  type: "object",
  key: "api/renamed.json",
  displayName: "renamed.json",
  size: 96,
};

export function renameDialog(overrides: Partial<RenameDialogState> = {}): RenameDialogState {
  return {
    kind: "rename",
    attemptId: 1,
    rows: [row],
    source,
    operation: "move",
    destinationBucket: source.bucket,
    destinationPrefix: source.prefix,
    remoteConflictPolicy: "overwrite",
    singleObjectName: "renamed.json",
    typed: "",
    ...overrides,
  };
}

export function renamePlan(overrides: Partial<RenamePlan> = {}): RenamePlan {
  return {
    operation: "move",
    sourceBucket: source.bucket,
    destinationBucket: source.bucket,
    destinationPrefix: source.prefix,
    remoteConflictPolicy: "overwrite",
    requiresMultipartCopy: false,
    warning: "",
    items: [
      {
        sourceKey: row.key,
        destinationKey: "api/renamed.json",
        deleteOriginalAfterCopy: true,
      },
    ],
    prefixItems: [],
    ...overrides,
  };
}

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
    id: tabId,
    connectionId,
    bucket: source.bucket,
    prefix: source.prefix,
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
    bucket: source.bucket,
    key,
    escapedKey: key,
    s3Uri: `s3://${source.bucket}/${key}`,
    contentType: "application/json",
    etag: "etag",
    metadata: {},
    tags: {},
  };
}
