import type {
  BrowseTabState,
  ConnectionId,
  ObjectRow,
  TabId,
} from "../../../../../../shared/types.js";
import type { RenameDialogState } from "../../../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../../../state/objectPageStore.js";

export const source = {
  tabId: "tab-1" as TabId,
  connectionId: "connection-1" as ConnectionId,
  bucket: "source-bucket",
  prefix: "docs/",
};

export const objectRow: ObjectRow = {
  id: "object:docs/report.txt",
  type: "object",
  key: "docs/report.txt",
  displayName: "report.txt",
  size: 1024,
};

export const prefixRow: ObjectRow = {
  id: "prefix:docs/photos/",
  type: "prefix",
  key: "docs/photos/",
  displayName: "photos",
};

export function browseTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: source.tabId,
    connectionId: source.connectionId,
    bucket: source.bucket,
    prefix: source.prefix,
    filterText: "",
    selectedKeys: [],
    loaded: true,
    ...overrides,
  };
}

export function renameDialog(overrides: Partial<RenameDialogState> = {}): RenameDialogState {
  return {
    kind: "rename",
    attemptId: 1,
    rows: [objectRow],
    source,
    operation: "move",
    destinationBucket: source.bucket,
    destinationPrefix: source.prefix,
    remoteConflictPolicy: "cancel",
    singleObjectName: "archive.txt",
    typed: "",
    ...overrides,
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

export function applyObjectPageUpdate(
  page: ObjectPageState,
  update: ObjectPageUpdater,
): ObjectPageState {
  return typeof update === "function" ? update(page) : update;
}
