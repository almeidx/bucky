import type { OperationReport } from "../../shared/types.js";
import type { ByteProgress } from "./operationQueueUploadOperationTypes.js";
import { runningUploadSummary } from "./operationQueueUploadProgress.js";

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
