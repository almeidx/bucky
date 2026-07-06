import { formatBytes } from "../../shared/model.js";
import type { ByteProgress } from "./operationQueueUploadOperationTypes.js";

export function runningUploadSummary(input: {
  queued: number;
  completed: number;
  bytes: ByteProgress;
}): string {
  return `Upload running: ${input.queued.toLocaleString()} queued, ${input.completed.toLocaleString()} complete, ${formatByteProgress(input.bytes)} uploaded.`;
}

function formatByteProgress(progress: ByteProgress): string {
  return progress.total === undefined
    ? formatBytes(progress.done)
    : formatBytes(progress.done) + " / " + formatBytes(progress.total);
}
