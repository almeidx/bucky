import type { DownloadOperationHost } from "./operationQueueDownloadOperation.js";
import type { DownloadTransferHost } from "./operationQueueDownloadRunner.js";
import type { OperationQueueHostContext } from "./operationQueueHostContext.js";
import { operationDetailStatusForTransfer } from "./operationQueueState.js";
import type { UploadOperationHost } from "./operationQueueUploadOperation.js";
import type { UploadTransferHost } from "./operationQueueUploadRunner.js";

export function createDownloadOperationHost(ctx: OperationQueueHostContext): DownloadOperationHost {
  return {
    adapter: ctx.adapter,
    operationSignal: ctx.operationSignal,
    markReportRunning: ctx.markReportRunning,
    updateReportSummary: ctx.updateReportSummary,
    createTransfer: (operationId, kind, connectionId, bucket, key) =>
      ctx.createTransfer(operationId, kind, connectionId, bucket, key),
    setDownloadContext: (id, context) => ctx.downloadContexts.set(id, context),
    getDownloadContext: (id) => ctx.downloadContexts.get(id),
    runLimited: ctx.runLimited,
    markTransferCanceled: ctx.markTransferCanceled,
    addReportDetail: ctx.addReportDetail,
    finishReport: ctx.finishReport,
    failReport: ctx.failReport,
    transferByteProgress: (operationId, kind) => ctx.transferByteProgress(operationId, kind),
    transferDetailStatus: (transfer) => operationDetailStatusForTransfer(transfer),
    downloadTransferHost: () => createDownloadTransferHost(ctx),
  };
}

export function createDownloadTransferHost(ctx: OperationQueueHostContext): DownloadTransferHost {
  return {
    adapter: ctx.adapter,
    partialRegistry: ctx.partialRegistry,
    setAbortController: ctx.setAbortController,
    deleteAbortController: ctx.deleteAbortController,
    emit: ctx.emit,
  };
}

export function createUploadOperationHost(ctx: OperationQueueHostContext): UploadOperationHost {
  return {
    operationSignal: ctx.operationSignal,
    markReportRunning: ctx.markReportRunning,
    updateReportSummary: ctx.updateReportSummary,
    createTransfer: (operationId, kind, connectionId, bucket, key) =>
      ctx.createTransfer(operationId, kind, connectionId, bucket, key),
    setUploadContext: (id, context) => ctx.uploadContexts.set(id, context),
    runLimited: ctx.runLimited,
    markTransferCanceled: ctx.markTransferCanceled,
    addReportDetail: ctx.addReportDetail,
    finishReport: ctx.finishReport,
    failReport: ctx.failReport,
    transferByteProgress: (operationId, kind) => ctx.transferByteProgress(operationId, kind),
    transferDetailStatus: (transfer) => operationDetailStatusForTransfer(transfer),
    uploadTransferHost: () => createUploadTransferHost(ctx),
  };
}

export function createUploadTransferHost(ctx: OperationQueueHostContext): UploadTransferHost {
  return {
    adapter: ctx.adapter,
    setAbortController: ctx.setAbortController,
    deleteAbortController: ctx.deleteAbortController,
    emit: ctx.emit,
  };
}
