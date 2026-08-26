import type {
  BrowseTabState,
  ConnectionId,
  ObjectRow,
  OperationId,
  OperationReport,
  TabId,
} from "../../../../../../shared/types.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import type { RenameDialogState } from "../../../../state/dialogStore.js";
import type { ObjectPageState } from "../../../../state/objectPageStore.js";

const tabId = "tab-1" as TabId;
export const connectionId = "connection-1" as ConnectionId;
const operationId = "operation-1" as OperationId;

export const source: DialogSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "docs/",
};

export const objectRow: ObjectRow = {
  id: "object:docs/report.txt",
  type: "object",
  key: "docs/report.txt",
  displayName: "report.txt",
  size: 1024,
};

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

export function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: source.bucket,
    prefix: source.prefix,
    filterText: "",
    selectedKeys: [objectRow.key],
    selectedRowIds: [objectRow.id],
    loaded: true,
    historyBack: [],
    historyForward: [],
    ...overrides,
  };
}

export function objectPage(): ObjectPageState {
  return {
    rows: [objectRow],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
  };
}

export function operationReport(): OperationReport {
  return {
    id: operationId,
    kind: "rename",
    status: "queued",
    createdAt: "2026-06-22T00:00:00.000Z",
    updatedAt: "2026-06-22T00:00:00.000Z",
    summary: "Queued rename.",
    itemCount: 1,
    succeeded: 0,
    failed: 0,
    canceled: 0,
    details: [],
  };
}
