import { formatBytes, formatCount } from "../../shared/model.js";
import { type DownloadRequest, type OperationReport } from "../../shared/types.js";
import { type ByteProgress } from "./operationQueueDownloadOperationTypes.js";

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

export function runningDownloadSummary(input: {
  queued: number;
  completed: number;
  bytes: ByteProgress;
  discoveredFromPrefixes: number;
  hasPrefixDownloads: boolean;
}): string {
  const queued = formatCount(input.queued);
  const complete = formatCount(input.completed);
  const bytes = formatByteProgress(input.bytes);
  if (input.hasPrefixDownloads) {
    return `Download running: ${queued} queued, ${formatCount(input.discoveredFromPrefixes)} discovered from prefixes, ${complete} complete, ${bytes} downloaded. Prefix totals are still being discovered.`;
  }
  return `Download running: ${queued} queued, ${complete} complete, ${bytes} downloaded.`;
}

export function listingDownloadPrefixSummary(
  prefix: string,
  discoveredFromPrefixes: number,
): string {
  return `Download running: listing ${prefix} (${formatCount(discoveredFromPrefixes)} discovered from prefixes). Prefix totals are still being discovered.`;
}

function formatByteProgress(progress: ByteProgress): string {
  return progress.total === undefined
    ? formatBytes(progress.done)
    : formatBytes(progress.done) + " / " + formatBytes(progress.total);
}
