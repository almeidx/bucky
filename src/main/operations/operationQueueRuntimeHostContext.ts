import type { OperationQueueChange } from "./operationQueueRuntime.js";
import type { ConnectionId, OperationReport, TransferId } from "../../shared/types.js";
import type { DownloadPartialRegistry } from "./operationQueueDownloadRunner.js";
import type { OperationQueueHostContext } from "./operationQueueHostContext.js";
import type { OperationQueueRuntimeRecords } from "./operationQueueRuntimeRecords.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

export interface OperationQueueRetryStarters {
  startDelete(input: unknown): Promise<OperationReport>;
  startRename(connectionId: unknown, plan: unknown): Promise<OperationReport>;
  startTagEdit(input: unknown): Promise<OperationReport>;
  startMetadataRewrite(input: unknown): Promise<OperationReport>;
}

export interface OperationQueueRuntimeLimiter {
  run<T>(connectionId: ConnectionId, fn: () => Promise<T>): Promise<T>;
}

export interface OperationQueueRuntimeHostContextOptions extends Pick<
  OperationQueueHostContext,
  "transfers" | "reports" | "downloadContexts" | "uploadContexts" | "operationContexts"
> {
  adapter: S3Adapter;
  abortControllers: Map<TransferId, AbortController>;
  emit(change?: OperationQueueChange): void;
  limiter: OperationQueueRuntimeLimiter;
  partialRegistry?: DownloadPartialRegistry;
  records: OperationQueueRuntimeRecords;
  retryStarters: OperationQueueRetryStarters;
  trackTransfer?(id: TransferId): void;
  settleTransfer?(id: TransferId): void;
  uploadRetryContext?: OperationQueueHostContext["uploadRetryContext"];
  failedReportDetails?: OperationQueueHostContext["failedReportDetails"];
}

export function createOperationQueueRuntimeHostContext({
  adapter,
  abortControllers,
  downloadContexts,
  emit,
  limiter,
  operationContexts,
  partialRegistry,
  records,
  reports,
  retryStarters,
  transfers,
  uploadContexts,
  trackTransfer,
  settleTransfer,
  uploadRetryContext,
  failedReportDetails,
}: OperationQueueRuntimeHostContextOptions): OperationQueueHostContext {
  return {
    adapter,
    partialRegistry,
    transfers,
    reports,
    downloadContexts,
    uploadContexts,
    operationContexts,
    uploadRetryContext,
    failedReportDetails,
    createReport: (kind, summary) => records.createReport(kind, summary),
    emit,
    operationSignal: (report) => records.operationSignal(report),
    markReportRunning: (report) => records.markReportRunning(report),
    updateReportSummary: (report, summary) => records.updateReportSummary(report, summary),
    createTransfer: (operationId, kind, connectionId, bucket, key) =>
      records.createTransfer(operationId, kind, connectionId, bucket, key),
    runLimited: (connectionId, fn) => limiter.run(connectionId, fn),
    markTransferCanceled: (transfer, message) => records.markTransferCanceled(transfer, message),
    addReportDetail: (report, detail) => records.addReportDetail(report, detail),
    finishReport: (report, options) => records.finishReport(report, options),
    failReport: (report, error, options) => records.failReport(report, error, options),
    transferByteProgress: (operationId, kind) => records.transferByteProgress(operationId, kind),
    setAbortController: (id, controller) => {
      abortControllers.set(id, controller);
      trackTransfer?.(id);
    },
    deleteAbortController: (id) => {
      abortControllers.delete(id);
      settleTransfer?.(id);
    },
    startDelete: retryStarters.startDelete,
    startRename: retryStarters.startRename,
    startTagEdit: retryStarters.startTagEdit,
    startMetadataRewrite: retryStarters.startMetadataRewrite,
  };
}
