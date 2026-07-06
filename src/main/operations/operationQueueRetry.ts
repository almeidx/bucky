import type { OperationId, OperationReport, TransferId } from "../../shared/types.js";
import { runDownloadTransferRetry } from "./operationQueueDownloadOperation.js";
import { renameRetryPlanFromFailedDetails } from "./operationQueueRenameRetryPlan.js";
import type { OperationQueueRetryHost, OperationRetryContext } from "./operationQueueRetryTypes.js";
import { prepareTransferForRetry } from "./operationQueueTransferRetryState.js";
import { runUploadOperation, runUploadTransferRetry } from "./operationQueueUploadOperation.js";
import { uploadRetryItemsFromFailedDetails } from "./operationQueueUploadRetryItems.js";

export type { OperationQueueRetryHost, OperationRetryContext } from "./operationQueueRetryTypes.js";

export async function retryTransfer(
  host: OperationQueueRetryHost,
  id: TransferId,
): Promise<OperationReport> {
  const transfer = host.transfers.find((item) => item.id === id);
  const downloadContext = host.downloadContexts.get(id);
  const uploadContext = host.uploadContexts.get(id);
  if (
    !transfer ||
    ((transfer.kind !== "download" || !downloadContext) &&
      (transfer.kind !== "upload" || !uploadContext))
  ) {
    throw new Error("Transfer cannot be retried.");
  }
  if (transfer.status !== "failed" && transfer.status !== "canceled") {
    throw new Error("Only failed or canceled transfers can be retried.");
  }
  const report = host.createReport(transfer.kind, "Retry queued.");
  prepareTransferForRetry(transfer, report.id);
  host.emit();
  if (transfer.kind === "upload") {
    void runUploadTransferRetry(host.uploadOperationHost(), report, transfer, uploadContext!);
  } else {
    void runDownloadTransferRetry(host.downloadOperationHost(), report, transfer, downloadContext!);
  }
  return structuredClone(report);
}

export async function retryOperation(
  host: OperationQueueRetryHost,
  id: OperationId,
): Promise<OperationReport> {
  const report = host.reports.find((item) => item.id === id);
  const context = host.operationContexts.get(id);
  if (!report || !context) {
    throw new Error("Operation report cannot be retried.");
  }
  if (report.status !== "failed") {
    throw new Error("Only failed operation reports can be retried.");
  }
  if (report.retryable !== true) {
    throw new Error("Operation report is no longer retryable.");
  }
  const failedDetails = report.details.filter((detail) => detail.status === "failed");
  if (failedDetails.length === 0) {
    throw new Error("Operation report has no failed items to retry.");
  }
  if (context.kind === "upload") {
    return retryUploadOperation(host, context, failedDetails);
  }
  if (context.kind === "delete") {
    return host.startDelete({
      ...context.input,
      keys: failedDetails.map((detail) => detail.key),
      prefixes: [],
    });
  }
  if (context.kind === "rename") {
    return retryRenameOperation(host, context, failedDetails);
  }
  if (context.kind === "tag-edit") {
    return host.startTagEdit(context.input);
  }
  return host.startMetadataRewrite(context.input);
}

async function retryUploadOperation(
  host: OperationQueueRetryHost,
  context: Extract<OperationRetryContext, { kind: "upload" }>,
  failedDetails: OperationReport["details"],
): Promise<OperationReport> {
  const items = uploadRetryItemsFromFailedDetails(context.attemptedItems, failedDetails);
  if (items.length === 0) {
    throw new Error("Upload report has no failed file uploads to retry.");
  }
  const retryReport = host.createReport("upload", "Upload retry queued.");
  const retryContext: OperationRetryContext = {
    kind: "upload",
    input: context.input,
    attemptedItems: [...items],
  };
  host.operationContexts.set(retryReport.id, retryContext);
  void runUploadOperation(
    host.uploadOperationHost(),
    retryReport,
    context.input,
    retryContext,
    items,
  );
  return structuredClone(retryReport);
}

async function retryRenameOperation(
  host: OperationQueueRetryHost,
  context: Extract<OperationRetryContext, { kind: "rename" }>,
  failedDetails: OperationReport["details"],
): Promise<OperationReport> {
  return host.startRename(
    context.connectionId,
    renameRetryPlanFromFailedDetails({
      plan: context.plan,
      attemptedItems: context.attemptedItems,
      failedDetails,
    }),
  );
}
