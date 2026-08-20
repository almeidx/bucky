import type {
  ConnectionId,
  OperationDetail,
  OperationId,
  OperationReport,
  TransferId,
  TransferItem,
} from "../../shared/types.js";
import type {
  DownloadPartialRegistry,
  DownloadTransferContext,
} from "./operationQueueDownloadRunner.js";
import type { OperationRetryContext } from "./operationQueueRetryTypes.js";
import type { ByteProgress } from "./operationQueueTransferState.js";
import type { UploadRetryContext } from "./operationQueueUploadOperation.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

export interface OperationQueueHostContext {
  adapter: S3Adapter;
  partialRegistry?: DownloadPartialRegistry;
  transfers: TransferItem[];
  reports: OperationReport[];
  downloadContexts: Map<TransferId, DownloadTransferContext>;
  uploadContexts: Map<TransferId, UploadRetryContext>;
  operationContexts: Map<OperationId, OperationRetryContext>;
  createReport(kind: OperationReport["kind"], summary: string): OperationReport;
  emit(): void;
  operationSignal(report: OperationReport): AbortSignal;
  markReportRunning(report: OperationReport): void;
  updateReportSummary(report: OperationReport, summary: string): void;
  createTransfer(
    operationId: OperationId,
    kind: TransferItem["kind"],
    connectionId: ConnectionId,
    bucket: string,
    key: string,
  ): TransferItem;
  runLimited<T>(connectionId: ConnectionId, fn: () => Promise<T>): Promise<T>;
  markTransferCanceled(transfer: TransferItem, message: string): void;
  addReportDetail(report: OperationReport, detail: OperationDetail): void;
  finishReport(report: OperationReport, options?: { canceled?: boolean }): void;
  failReport(report: OperationReport, error: unknown, options?: { countFailure?: boolean }): void;
  transferByteProgress(operationId: OperationId, kind: TransferItem["kind"]): ByteProgress;
  setAbortController(id: TransferId, controller: AbortController): void;
  deleteAbortController(id: TransferId): void;
  startDelete(input: unknown): Promise<OperationReport>;
  startRename(connectionId: unknown, plan: unknown): Promise<OperationReport>;
  startTagEdit(input: unknown): Promise<OperationReport>;
  startMetadataRewrite(input: unknown): Promise<OperationReport>;
}
