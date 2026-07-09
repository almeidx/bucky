import { formatBytes, formatCount } from "../../shared/model.js";
import type { ByteProgress } from "./operationQueueUploadOperationTypes.js";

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
