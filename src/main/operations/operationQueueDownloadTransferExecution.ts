import type { DownloadRequest, OperationReport, TransferItem } from "../../shared/types.js";
import {
  runDownloadTransfer,
  type DownloadTransferContext,
} from "./operationQueueDownloadRunner.js";
import type { DownloadOperationHost } from "./operationQueueDownloadOperationTypes.js";
import type { DownloadDirectory } from "./operationQueueDownloadDirectory.js";

export async function runDownloadTransferRetry(
  host: DownloadOperationHost,
  report: OperationReport,
  transfer: TransferItem,
  context: DownloadTransferContext,
): Promise<void> {
  const signal = host.operationSignal(report);
  host.markReportRunning(report);
  await host.runLimited(transfer.connectionId, async () => {
    if (signal.aborted || transfer.status === "canceled") {
      host.markTransferCanceled(transfer, "Canceled before download started.");
    } else {
      await runDownloadTransfer(host.downloadTransferHost(), {
        transfer,
        context,
        preferredDestination: transfer.destination,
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

export async function enqueueDownloadTransfer(
  host: DownloadOperationHost,
  report: OperationReport,
  request: DownloadRequest,
  key: string,
  destinationRoot: string,
  stripPrefix: string,
  operationSignal: AbortSignal,
  onProgress?: () => void,
  directory?: DownloadDirectory,
): Promise<void> {
  const transfer = host.createTransfer(
    report.id,
    "download",
    request.connectionId,
    request.bucket,
    key,
  );
  host.setDownloadContext(transfer.id, { request, destinationRoot, stripPrefix, directory });
  await host.runLimited(request.connectionId, async () => {
    if (operationSignal.aborted || transfer.status === "canceled") {
      host.markTransferCanceled(transfer, "Canceled before download started.");
    } else {
      await runDownloadTransfer(host.downloadTransferHost(), {
        transfer,
        context: host.getDownloadContext(transfer.id)!,
        onProgress,
      });
    }
    host.addReportDetail(report, {
      key,
      status: host.transferDetailStatus(transfer),
      message: transfer.message,
      error: transfer.error,
    });
    onProgress?.();
  });
}
