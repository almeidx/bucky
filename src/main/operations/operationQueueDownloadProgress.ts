import { formatBytes } from "../../shared/model.js";
import type { ByteProgress } from "./operationQueueDownloadOperationTypes.js";

export function runningDownloadSummary(input: {
  queued: number;
  completed: number;
  bytes: ByteProgress;
  discoveredFromPrefixes: number;
  hasPrefixDownloads: boolean;
}): string {
  const queued = input.queued.toLocaleString();
  const complete = input.completed.toLocaleString();
  const bytes = formatByteProgress(input.bytes);
  if (input.hasPrefixDownloads) {
    return `Download running: ${queued} queued, ${input.discoveredFromPrefixes.toLocaleString()} discovered from prefixes, ${complete} complete, ${bytes} downloaded. Prefix totals are still being discovered.`;
  }
  return `Download running: ${queued} queued, ${complete} complete, ${bytes} downloaded.`;
}

export function listingDownloadPrefixSummary(
  prefix: string,
  discoveredFromPrefixes: number,
): string {
  return `Download running: listing ${prefix} (${discoveredFromPrefixes.toLocaleString()} discovered from prefixes). Prefix totals are still being discovered.`;
}

function formatByteProgress(progress: ByteProgress): string {
  return progress.total === undefined
    ? formatBytes(progress.done)
    : formatBytes(progress.done) + " / " + formatBytes(progress.total);
}
