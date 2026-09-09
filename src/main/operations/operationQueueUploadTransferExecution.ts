import type { OperationReport, TransferItem, UploadRequest } from "../../shared/types.js";
import type { UploadPlanItem } from "./operationQueueUploadDiscovery.js";
import type {
  UploadOperationHost,
  UploadRetryContext,
} from "./operationQueueUploadOperationTypes.js";
import { runUploadTransfer } from "./operationQueueUploadRunner.js";

export async function runUploadTransferRetry(
  host: UploadOperationHost,
  report: OperationReport,
  transfer: TransferItem,
  context: UploadRetryContext,
): Promise<void> {
  const signal = host.operationSignal(report);
  host.markReportRunning(report);
  await host.runLimited(transfer.connectionId, async () => {
    if (signal.aborted || transfer.status === "canceled") {
      host.markTransferCanceled(transfer, "Canceled before upload started.");
    } else {
      await runUploadTransfer(host.uploadTransferHost(), {
        transfer,
        request: context.request,
        item: context.item,
        operationSignal: signal,
      });
    }
    host.addReportDetail(report, {
      key: transfer.key,
      status: host.transferDetailStatus(transfer),
      message: transfer.message,
      error: transfer.error,
    });
    host.finishReport(report, { canceled: signal.aborted });
  });
}

export async function enqueueUploadTransfer(
  host: UploadOperationHost,
  report: OperationReport,
  request: UploadRequest,
  item: UploadPlanItem,
  operationSignal: AbortSignal,
  onProgress?: () => void,
  onSettled?: (transfer: TransferItem) => void,
): Promise<void> {
  const transfer = host.createTransfer(
    report.id,
    "upload",
    request.connectionId,
    request.bucket,
    item.key,
  );
  transfer.bytesTotal = item.size;
  host.setUploadContext(transfer.id, { request, item });
  await host.runLimited(request.connectionId, async () => {
    if (operationSignal.aborted || transfer.status === "canceled") {
      host.markTransferCanceled(transfer, "Canceled before upload started.");
    } else {
      await runUploadTransfer(host.uploadTransferHost(), {
        transfer,
        request,
        item,
        operationSignal,
        onProgress,
      });
    }
    onSettled?.(transfer);
    host.addReportDetail(report, {
      key: item.key,
      status: host.transferDetailStatus(transfer),
      message: transfer.message,
      error: transfer.error,
    });
    onProgress?.();
  });
}
