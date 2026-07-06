import type { OperationReport } from "../../shared/types.js";
import type { DownloadRequest } from "../../shared/types.js";
import type { ByteProgress } from "./operationQueueDownloadOperationTypes.js";
import {
  listingDownloadPrefixSummary,
  runningDownloadSummary,
} from "./operationQueueDownloadProgress.js";

export interface DownloadOperationProgressState {
  discoveredFromPrefixes: number;
  hasPrefixDownloads: boolean;
  queued: number;
}

export interface DownloadOperationProgressHost {
  transferByteProgress(reportId: OperationReport["id"], kind: "download"): ByteProgress;
  updateReportSummary(report: OperationReport, summary: string): void;
}

export function createDownloadOperationProgressState(
  request: Pick<DownloadRequest, "prefixes">,
): DownloadOperationProgressState {
  return {
    discoveredFromPrefixes: 0,
    hasPrefixDownloads: request.prefixes.length > 0,
    queued: 0,
  };
}

export function queueDirectDownload(progress: DownloadOperationProgressState): void {
  progress.queued += 1;
}

export function queuePrefixDownload(progress: DownloadOperationProgressState): void {
  progress.queued += 1;
  progress.discoveredFromPrefixes += 1;
}

export function updateDownloadOperationProgress(
  host: DownloadOperationProgressHost,
  report: OperationReport,
  progress: DownloadOperationProgressState,
): void {
  host.updateReportSummary(
    report,
    runningDownloadSummary({
      queued: progress.queued,
      completed: report.succeeded,
      bytes: host.transferByteProgress(report.id, "download"),
      discoveredFromPrefixes: progress.discoveredFromPrefixes,
      hasPrefixDownloads: progress.hasPrefixDownloads,
    }),
  );
}

export function updateDownloadPrefixListingProgress(
  host: DownloadOperationProgressHost,
  report: OperationReport,
  prefix: string,
  progress: DownloadOperationProgressState,
): void {
  host.updateReportSummary(
    report,
    listingDownloadPrefixSummary(prefix, progress.discoveredFromPrefixes),
  );
}
