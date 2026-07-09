import { formatBytes, formatCount } from "../../shared/model.js";
import type { ByteProgress } from "./operationQueueDownloadOperationTypes.js";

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
