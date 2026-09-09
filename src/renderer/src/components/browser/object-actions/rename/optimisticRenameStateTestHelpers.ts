import type {
  BrowseTabState,
  ConnectionId,
  ObjectRow,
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
