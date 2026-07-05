import type {
  BrowseTabState,
  ConnectionId,
  HeadObjectDetails,
  ObjectRow,
  OperationId,
  OperationReport,
  TabId,
  TransferId,
  TransferItem,
} from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

export const connectionId = "conn_workspace" as ConnectionId;
export const tabId = "tab_workspace" as TabId;
export const row: ObjectRow = {
  id: "object:logs/app.log",
  type: "object",
  key: "logs/app.log",
  displayName: "app.log",
  size: 42,
  contentType: "text/plain",
};
export const secondRow: ObjectRow = {
  id: "object:logs/audit.json",
  type: "object",
  key: "logs/audit.json",
  displayName: "audit.json",
  size: 24,
  contentType: "application/json",
};

export const tab: BrowseTabState = {
  id: tabId,
  connectionId,
  bucket: "workspace-bucket",
  prefix: "logs/",
  filterText: "",
  selectedKeys: [row.key],
  selectedRowIds: [row.id],
  loaded: true,
  historyBack: [],
  historyForward: [],
};

export const page: ObjectPageState = {
  rows: [row, secondRow],
  isTruncated: true,
  loading: false,
  status: "Loaded.",
  fullyLoaded: false,
};

export const details: HeadObjectDetails = {
  bucket: "workspace-bucket",
  key: row.key,
  escapedKey: row.key,
  s3Uri: `s3://workspace-bucket/${row.key}`,
  size: row.size,
  contentType: row.contentType,
  metadata: {},
};

export const transfer: TransferItem = {
  id: "transfer_workspace" as TransferId,
  operationId: "op_workspace" as OperationId,
  kind: "download",
  status: "running",
  connectionId,
  bucket: "workspace-bucket",
  key: row.key,
  bytesDone: 4,
  bytesTotal: 42,
  attempts: 1,
  message: "Downloading",
};

export const report: OperationReport = {
  id: "op_workspace" as OperationId,
  kind: "download",
  status: "running",
  createdAt: "2026-06-20T00:00:00.000Z",
  updatedAt: "2026-06-20T00:00:00.000Z",
  summary: "Downloading 1 item.",
  itemCount: 1,
  succeeded: 0,
  failed: 0,
  canceled: 0,
  details: [],
};
