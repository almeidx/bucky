import { formatByteProgress, formatCount } from "../../shared/modelFormatting.js";
import type { OperationReport, UploadRequest } from "../../shared/types.js";
import { discoverUploadItems, type UploadPlanItem } from "./operationQueueUploadDiscovery.js";
import type {
  ByteProgress,
  UploadOperationHost,
  UploadOperationRetryContext,
} from "./operationQueueUploadOperationTypes.js";
import { createUploadRetryItemRecorder } from "./operationQueueUploadRetryItems.js";
import { enqueueUploadTransfer } from "./operationQueueUploadTransferExecution.js";
import { OperationQueueTransferWork } from "./operationQueueTransferWork.js";
export type {
  ByteProgress,
  UploadOperationHost,
  UploadOperationRetryContext,
  UploadRetryContext,
} from "./operationQueueUploadOperationTypes.js";
export { runUploadTransferRetry } from "./operationQueueUploadTransferExecution.js";

export async function runUploadOperation(
  host: UploadOperationHost,
  report: OperationReport,
  request: UploadRequest,
  retryContext: UploadOperationRetryContext,
  retryItems?: AsyncIterable<UploadPlanItem> | Iterable<UploadPlanItem>,
): Promise<void> {
  const signal = host.operationSignal(report);
  const work = new OperationQueueTransferWork();
  const rememberFailedItem = createUploadRetryItemRecorder(retryContext);
  try {
    host.markReportRunning(report);
    const progress = createUploadOperationProgressState();
    const updateProgress = () => {
      updateUploadOperationProgress(host, report, progress);
    };
    updateProgress();
    const items = retryItems ?? discoverUploadItems(request, signal);
    for await (const item of items) {
      if (signal.aborted) {
        break;
      }
      queueUpload(progress);
      work.add(
        enqueueUploadTransfer(host, report, request, item, signal, updateProgress, (transfer) => {
          if (transfer.status === "failed") {
            rememberFailedItem(item);
          }
        }),
      );
      updateProgress();
      await work.waitForCapacity();
      if (signal.aborted) {
        break;
      }
    }
    if (progress.queued === 0) {
      host.updateReportSummary(report, "Upload finished: no files found.");
    }
    await work.finish();
    host.finishReport(report, { canceled: signal.aborted });
  } catch (error) {
    await work.drain();
    if (signal.aborted) {
      host.finishReport(report, { canceled: true });
    } else {
      host.failReport(report, error);
    }
  }
}

export interface UploadOperationProgressState {
  queued: number;
}

export interface UploadOperationProgressHost {
  transferByteProgress(reportId: OperationReport["id"], kind: "upload"): ByteProgress;
  updateReportSummary(report: OperationReport, summary: string): void;
}

export function createUploadOperationProgressState(): UploadOperationProgressState {
  return {
    queued: 0,
  };
}

export function queueUpload(progress: UploadOperationProgressState): void {
  progress.queued += 1;
}

export function updateUploadOperationProgress(
  host: UploadOperationProgressHost,
  report: OperationReport,
  progress: UploadOperationProgressState,
): void {
  host.updateReportSummary(
    report,
    runningUploadSummary({
      queued: progress.queued,
      completed: report.succeeded,
      bytes: host.transferByteProgress(report.id, "upload"),
    }),
  );
}

export function runningUploadSummary(input: {
  queued: number;
  completed: number;
  bytes: ByteProgress;
}): string {
  return `Upload running: ${formatCount(input.queued)} queued, ${formatCount(input.completed)} complete, ${formatByteProgress(input.bytes)} uploaded.`;
}
