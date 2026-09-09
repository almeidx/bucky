import { SINGLE_COPY_LIMIT_BYTES } from "../../shared/constants.js";
import type {
  OperationId,
  OperationReport,
  RenamePlan,
  RenamePlanItem,
  TransferId,
  TransferItem,
} from "../../shared/types.js";
import { runDownloadTransferRetry } from "./operationQueueDownloadOperation.js";
import type { OperationQueueRetryHost, OperationRetryContext } from "./operationQueueRetryTypes.js";
import { runUploadOperation, runUploadTransferRetry } from "./operationQueueUploadOperation.js";
import type { UploadPlanItem } from "./operationQueueUploadDiscovery.js";
import { uploadRetryItemsFromFailedDetails } from "./operationQueueUploadRetryItems.js";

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
  if (!report) {
    throw new Error("Operation report cannot be retried.");
  }
  if (report.status !== "failed") {
    throw new Error("Only failed operation reports can be retried.");
  }
  if (!context) {
    throw new Error("Operation report cannot be retried.");
  }
  if (report.retryable !== true) {
    throw new Error("Operation report is no longer retryable.");
  }
  // Claim the action before any archive I/O so concurrent clicks cannot launch duplicates.
  host.operationContexts.delete(id);
  try {
    // Upload retries stream their private failed-item spool directly. Other operation retries
    // preserve exact keys from private context rather than using redacted export details.
    const streamedUpload =
      report.detailsArchived && context.kind === "upload" && context.failedItems;
    const failedDetails: OperationReport["details"] = [];
    if (!streamedUpload) {
      if (report.detailsArchived && host.failedReportDetails) {
        for await (const detail of host.failedReportDetails(id)) failedDetails.push(detail);
      } else {
        failedDetails.push(...report.details.filter((detail) => detail.status === "failed"));
      }
    }
    if (!streamedUpload && failedDetails.length === 0) {
      throw new Error("Operation report has no failed items to retry.");
    }
    const replacement = await launchOperationRetry(host, context, failedDetails);
    delete report.retryable;
    host.emit();
    return replacement;
  } catch (error) {
    host.operationContexts.set(id, context);
    throw error;
  }
}

function launchOperationRetry(
  host: OperationQueueRetryHost,
  context: OperationRetryContext,
  failedDetails: OperationReport["details"],
): Promise<OperationReport> {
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
  let items: AsyncIterable<UploadPlanItem> | UploadPlanItem[];
  if (context.failedItems && failedDetails.length === 0) {
    items = context.failedItems();
  } else if (context.failedItems) {
    const keys = new Set(failedDetails.map((detail) => detail.key));
    const matching = [];
    for await (const item of context.failedItems()) if (keys.has(item.key)) matching.push(item);
    items = uploadRetryItemsFromFailedDetails(matching, failedDetails);
  } else {
    items = uploadRetryItemsFromFailedDetails(context.attemptedItems, failedDetails);
  }
  if (Array.isArray(items) && items.length === 0) {
    throw new Error("Upload report has no failed file uploads to retry.");
  }
  const retryReport = host.createReport("upload", "Upload retry queued.");
  const retryContext: OperationRetryContext = host.uploadRetryContext?.(
    retryReport.id,
    context.input,
  ) ?? {
    kind: "upload",
    input: context.input,
    attemptedItems: [],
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

function renameRetryPlanFromFailedDetails(input: {
  plan: RenamePlan;
  attemptedItems: RenamePlanItem[];
  failedDetails: OperationReport["details"];
}): RenamePlan {
  const items = input.failedDetails.flatMap((detail) => {
    if (!detail.targetKey) {
      return [];
    }
    const attempted = input.attemptedItems.find(
      (item) => item.sourceKey === detail.key && item.destinationKey === detail.targetKey,
    );
    const retryItem: RenamePlanItem = {
      sourceKey: detail.key,
      destinationKey: detail.targetKey,
      deleteOriginalAfterCopy:
        attempted?.deleteOriginalAfterCopy ?? input.plan.operation === "move",
    };
    if (attempted?.size !== undefined) {
      retryItem.size = attempted.size;
    }
    return [retryItem];
  });
  if (items.length === 0) {
    throw new Error("Rename report has no failed object moves to retry.");
  }
  return {
    ...input.plan,
    items,
    prefixItems: [],
    requiresMultipartCopy: items.some((item) => (item.size ?? 0) > SINGLE_COPY_LIMIT_BYTES),
  };
}

export function prepareTransferForRetry(transfer: TransferItem, operationId: OperationId): void {
  transfer.operationId = operationId;
  transfer.status = "queued";
  transfer.message = "Retry queued.";
  transfer.error = undefined;
  transfer.startedAt = undefined;
  transfer.completedAt = undefined;
  transfer.bytesDone = 0;
  transfer.bytesTotal = undefined;
}
