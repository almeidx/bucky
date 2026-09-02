import type {
  ConnectionId,
  OperationId,
  OperationReport,
  RendererSnapshot,
  TabId,
} from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DownloadDialogState } from "../../state/dialogStore.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

export const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;
const operationId = "operation-1" as OperationId;

const source: DialogSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "",
};

export function downloadDialog(overrides: Partial<DownloadDialogState> = {}): DownloadDialogState {
  return {
    kind: "download",
    keys: ["manifest.json"],
    prefixes: [],
    source,
    destination: "",
    destinationKind: "directory",
    pathLayout: "selection",
    conflictPolicy: "rename",
    rememberDefault: false,
    alwaysAsk: false,
    ...overrides,
  };
}

export function objectPage(): ObjectPageState {
  return {
    rows: [
      {
        id: "object:manifest.json",
        type: "object",
        key: "manifest.json",
        displayName: "manifest.json",
      },
    ],
    isTruncated: false,
    loading: false,
    status: "Loaded manifest.",
    fullyLoaded: true,
  };
}

export function snapshotWithConfig(config: {
  alwaysAskDownloadDirectory?: boolean;
  defaultDownloadDirectory?: string;
}): RendererSnapshot {
  return {
    config: {
      alwaysAskDownloadDirectory: config.alwaysAskDownloadDirectory ?? false,
      defaultDownloadDirectory: config.defaultDownloadDirectory,
    },
  } as RendererSnapshot;
}

export function operationReport(): OperationReport {
  return {
    id: operationId,
    kind: "download",
    status: "queued",
    createdAt: "2026-06-21T12:00:00.000Z",
    updatedAt: "2026-06-21T12:00:00.000Z",
    summary: "Download queued.",
    itemCount: 1,
    succeeded: 0,
    failed: 0,
    canceled: 0,
    details: [],
  };
}
