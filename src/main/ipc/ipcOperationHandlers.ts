import { ipcMain } from "electron";
import { randomUUID } from "node:crypto";
import { open, rename, rm } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import type {
  AppState,
  ConnectionId,
  OperationDetail,
  OperationId,
  OperationReport,
  TransferId,
} from "../../shared/types.js";
import { isRecord } from "../../shared/guards.js";
import { isTerminalOperationStatus } from "../operations/operationQueueReportState.js";
import { chooseSavePath } from "../platform/platform.js";
import { normalizeOperationReport } from "../reports/reportPersistenceNormalization.js";
import { normalizeOperationDetails } from "../reports/reportPersistenceRestoredDetails.js";
import { normalizeConnectionId, normalizeRequiredId } from "./ipcInputPrimitives.js";

export interface OperationIpcHost {
  queue: {
    readonly reports: OperationReport[];
    reportDetails(id: OperationId): AsyncIterable<OperationDetail>;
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
  stateStore: { readonly snapshot: Pick<AppState, "recentReports"> };
  getMainWindow(): { webContents: unknown } | undefined;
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
  ipcMain.handle("operation:export-report", async (event, id: unknown) => {
    if (event.sender !== host.getMainWindow()?.webContents) {
      throw new Error("Report exports are only accepted from the main window.");
    }
    const operationId = normalizeRequiredOperationId(id);
    const report =
      host.queue.reports.find((item) => item.id === operationId) ??
      host.stateStore.snapshot.recentReports.find((item) => item.id === operationId);
    if (!report) throw new Error("The operation report is no longer retained.");
    if (!isTerminalOperationStatus(report.status)) {
      throw new Error("Wait for the operation to finish before exporting its report.");
    }
    await exportOperationReport(host, report);
  });
}

async function exportOperationReport(
  host: OperationIpcHost,
  report: OperationReport,
): Promise<void> {
  const normalized = normalizeOperationReport(report);
  if (!normalized) throw new Error("The operation report is invalid.");
  const {
    details: _details,
    detailsArchived: _detailsArchived,
    retryable: _retryable,
    ...header
  } = normalized;
  const details = report.detailsArchived
    ? host.queue.reportDetails(report.id)
    : (async function* () {
        yield* normalized.details;
      })();
  const iterator = details[Symbol.asyncIterator]();
  try {
    // Open the source before the dialog so retention cannot remove an export in progress.
    let next = await iterator.next();
    const destination = await chooseSavePath(`bucky-${report.kind}-report.json`);
    if (!destination) return;
    const temporary = join(dirname(destination), `.${basename(destination)}.${randomUUID()}.tmp`);
    const output = await open(temporary, "wx", 0o600);
    try {
      try {
        await output.writeFile(`${JSON.stringify(header).slice(0, -1)},"details":[`);
        let separator = "";
        let count = 0;
        while (!next.done) {
          const detail = normalizeOperationDetails([next.value])[0];
          if (!detail) throw new Error("The operation report contains an invalid detail.");
          await output.writeFile(`${separator}${JSON.stringify(detail)}`);
          separator = ",";
          count += 1;
          next = await iterator.next();
        }
        if (report.detailsArchived && count !== report.itemCount) {
          throw new Error("The operation report archive is incomplete.");
        }
        await output.writeFile("]}\n");
      } finally {
        await output.close();
      }
      await rename(temporary, destination);
    } finally {
      await rm(temporary, { force: true });
    }
  } finally {
    await iterator.return?.();
  }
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

function normalizeRequiredTransferId(value: unknown): TransferId {
  return normalizeRequiredId(value, INVALID_TRANSFER_ID_ERROR) as TransferId;
}

function normalizeRequiredOperationId(value: unknown): OperationId {
  return normalizeRequiredId(value, INVALID_OPERATION_ID_ERROR) as OperationId;
}
