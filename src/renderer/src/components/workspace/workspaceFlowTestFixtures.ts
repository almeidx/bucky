import type {
  BrowseTabState,
  ConnectionId,
  ConnectionMetadata,
  HeadObjectDetails,
  ObjectRow,
  OperationId,
  OperationReport,
  RendererSnapshot,
  TabId,
  TransferId,
  TransferItem,
} from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

const connectionId = "conn_workspace" as ConnectionId;
const tabId = "tab_workspace" as TabId;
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
  sort: { column: "name", direction: "asc", complete: true },
  selectedKeys: [row.key],
  selectedRowIds: [row.id],
  loaded: true,
  historyBack: [],
  historyForward: [],
};

export const connection: ConnectionMetadata = {
  id: connectionId,
  displayName: "Workspace",
  provider: "aws-s3",
  endpoint: "https://s3.amazonaws.com",
  region: "us-east-1",
  addressing: "virtual",
  maskedAccessKeyId: "AKIA...TEST",
  skipTlsVerify: false,
  acceptedHttpWarning: true,
  acceptedTlsWarning: false,
  pinnedBuckets: ["workspace-bucket"],
  bucketRegions: {},
  status: "verified",
  secretStorage: "keyring",
  createdAt: "2026-06-20T00:00:00.000Z",
  updatedAt: "2026-06-20T00:00:00.000Z",
};

export interface WorkspaceSnapshotOptions {
  connection: ConnectionMetadata;
  layout: Pick<RendererSnapshot["state"]["layout"], "inspectorOpen" | "transferDrawerOpen">;
  tab?: BrowseTabState;
}

export function makeWorkspaceSnapshot({
  connection: activeConnection,
  layout,
  tab: activeTab,
}: WorkspaceSnapshotOptions): RendererSnapshot {
  return {
    config: {
      schemaVersion: 1,
      rowSoftCeiling: 250_000,
      alwaysAskDownloadDirectory: false,
      verboseLogging: false,
      connections: [activeConnection],
    },
    state: {
      schemaVersion: 1,
      activeTabId: activeTab?.id,
      tabs: activeTab ? [activeTab] : [],
      layout: { ...layout, diagnosticsOpen: false },
      recentReports: [],
    },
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
