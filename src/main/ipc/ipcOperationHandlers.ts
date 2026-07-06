import { ipcMain } from "electron";
import type { ConnectionId, OperationId, TransferId } from "../../shared/types.js";

export interface OperationIpcHost {
  queue: {
    startDownload(request: Record<string, unknown>): Promise<unknown>;
    startUpload(request: Record<string, unknown>): Promise<unknown>;
    startDelete(plan: Record<string, unknown>): Promise<unknown>;
    startRename(connectionId: ConnectionId, plan: Record<string, unknown>): Promise<unknown>;
    startTagEdit(input: Record<string, unknown>): Promise<unknown>;
    startMetadataRewrite(input: Record<string, unknown>): Promise<unknown>;
    cancelTransfer(id: TransferId): Promise<unknown> | unknown;
    retryTransfer(id: TransferId): Promise<unknown>;
    cancelOperation(id: OperationId): Promise<unknown> | unknown;
    retryOperation(id: OperationId): Promise<unknown>;
  };
}

export function registerOperationIpc(host: OperationIpcHost): void {
  ipcMain.handle("operation:download", async (_event, request: unknown) =>
    host.queue.startDownload(
      normalizeOperationObjectInput(request, INVALID_DOWNLOAD_OPERATION_INPUT_ERROR),
    ),
  );
  ipcMain.handle("operation:upload", async (_event, request: unknown) =>
    host.queue.startUpload(
      normalizeOperationObjectInput(request, INVALID_UPLOAD_OPERATION_INPUT_ERROR),
    ),
  );
  ipcMain.handle("operation:delete", async (_event, plan: unknown) =>
    host.queue.startDelete(
      normalizeOperationObjectInput(plan, INVALID_DELETE_OPERATION_INPUT_ERROR),
    ),
  );
  ipcMain.handle("operation:rename", async (_event, connectionId: unknown, plan: unknown) =>
    host.queue.startRename(
      normalizeConnectionId(connectionId),
      normalizeOperationObjectInput(plan, INVALID_RENAME_OPERATION_INPUT_ERROR),
    ),
  );
  ipcMain.handle("operation:tag-edit", async (_event, input: unknown) =>
    host.queue.startTagEdit(
      normalizeOperationObjectInput(input, INVALID_TAG_OPERATION_INPUT_ERROR),
    ),
  );
  ipcMain.handle("operation:metadata-rewrite", async (_event, input: unknown) =>
    host.queue.startMetadataRewrite(
      normalizeOperationObjectInput(input, INVALID_METADATA_OPERATION_INPUT_ERROR),
    ),
  );
  ipcMain.handle("transfer:cancel", async (_event, id: unknown) =>
    host.queue.cancelTransfer(normalizeRequiredTransferId(id)),
  );
  ipcMain.handle("transfer:retry", async (_event, id: unknown) =>
    host.queue.retryTransfer(normalizeRequiredTransferId(id)),
  );
  ipcMain.handle("operation:cancel", async (_event, id: unknown) =>
    host.queue.cancelOperation(normalizeRequiredOperationId(id)),
  );
  ipcMain.handle("operation:retry", async (_event, id: unknown) =>
    host.queue.retryOperation(normalizeRequiredOperationId(id)),
  );
}

const INVALID_TRANSFER_ID_ERROR = "Transfer id must be a non-empty string.";
const INVALID_OPERATION_ID_ERROR = "Operation id must be a non-empty string.";
const INVALID_DOWNLOAD_OPERATION_INPUT_ERROR = "Download operation input must be an object.";
const INVALID_UPLOAD_OPERATION_INPUT_ERROR = "Upload operation input must be an object.";
const INVALID_DELETE_OPERATION_INPUT_ERROR = "Delete operation input must be an object.";
const INVALID_RENAME_OPERATION_INPUT_ERROR = "Rename operation input must be an object.";
const INVALID_TAG_OPERATION_INPUT_ERROR = "Tag edit operation input must be an object.";
const INVALID_METADATA_OPERATION_INPUT_ERROR =
  "Metadata rewrite operation input must be an object.";

function normalizeOperationObjectInput(input: unknown, message: string): Record<string, unknown> {
  if (!isRecord(input)) {
    throw new Error(message);
  }
  return input;
}

function normalizeConnectionId(value: unknown): ConnectionId {
  return normalizeRequiredString(value, "Connection id") as ConnectionId;
}

function normalizeRequiredString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} must not be empty.`);
  }
  return trimmed;
}

function normalizeRequiredTransferId(value: unknown): TransferId {
  return normalizeRequiredId(value, INVALID_TRANSFER_ID_ERROR) as TransferId;
}

function normalizeRequiredOperationId(value: unknown): OperationId {
  return normalizeRequiredId(value, INVALID_OPERATION_ID_ERROR) as OperationId;
}

function normalizeRequiredId(value: unknown, message: string): string {
  if (typeof value !== "string") {
    throw new Error(message);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(message);
  }
  return trimmed;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
