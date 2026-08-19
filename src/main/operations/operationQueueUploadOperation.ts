import { formatBytes, formatCount } from "../../shared/model.js";
import { type OperationReport, type UploadRequest } from "../../shared/types.js";
import { discoverUploadItems, type UploadPlanItem } from "./operationQueueUploadDiscovery.js";
import {
  type ByteProgress,
  type UploadOperationHost,
  type UploadOperationRetryContext,
} from "./operationQueueUploadOperationTypes.js";
import { rememberUploadRetryItem } from "./operationQueueUploadRetryItems.js";
import { enqueueUploadTransfer } from "./operationQueueUploadTransferExecution.js";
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
  retryItems?: UploadPlanItem[],
): Promise<void> {
  const signal = host.operationSignal(report);
  const tasks: Promise<void>[] = [];
  try {
    host.markReportRunning(report);
    const progress = createUploadOperationProgressState();
    const updateProgress = () => {
      updateUploadOperationProgress(host, report, progress);
    };
    updateProgress();
    const items = retryItems ?? (await discoverUploadItems(request, signal));
    if (items.length === 0) {
      host.updateReportSummary(report, "Upload finished: no files found.");
    }
    for (const item of items) {
      if (signal.aborted) {
        break;
      }
      rememberUploadRetryItem(retryContext, item);
      queueUpload(progress);
      tasks.push(enqueueUploadTransfer(host, report, request, item, signal, updateProgress));
      updateProgress();
    }
    await Promise.all(tasks);
    host.finishReport(report, { canceled: signal.aborted });
  } catch (error) {
    await Promise.allSettled(tasks);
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

function formatByteProgress(progress: ByteProgress): string {
  return progress.total === undefined
    ? formatBytes(progress.done)
    : formatBytes(progress.done) + " / " + formatBytes(progress.total);
}
