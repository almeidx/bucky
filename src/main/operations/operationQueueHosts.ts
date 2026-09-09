import type { OperationQueueHostContext } from "./operationQueueHostContext.js";
import type { OperationQueueRetryHost } from "./operationQueueRetryTypes.js";
import {
  createDownloadOperationHost,
  createUploadOperationHost,
} from "./operationQueueTransferHosts.js";
export type { OperationQueueHostContext } from "./operationQueueHostContext.js";
export {
  createDeleteOperationHost,
  createRenameOperationHost,
  createSingleObjectOperationHost,
} from "./operationQueueMutationHosts.js";
export {
  createDownloadOperationHost,
  createUploadOperationHost,
} from "./operationQueueTransferHosts.js";

export function createRetryHost(ctx: OperationQueueHostContext): OperationQueueRetryHost {
  return {
    transfers: ctx.transfers,
    reports: ctx.reports,
    downloadContexts: ctx.downloadContexts,
    uploadContexts: ctx.uploadContexts,
    operationContexts: ctx.operationContexts,
    uploadRetryContext: ctx.uploadRetryContext,
    failedReportDetails: ctx.failedReportDetails,
    createReport: ctx.createReport,
    emit: ctx.emit,
    downloadOperationHost: () => createDownloadOperationHost(ctx),
    uploadOperationHost: () => createUploadOperationHost(ctx),
    startDelete: ctx.startDelete,
    startRename: ctx.startRename,
    startTagEdit: ctx.startTagEdit,
    startMetadataRewrite: ctx.startMetadataRewrite,
  };
}
