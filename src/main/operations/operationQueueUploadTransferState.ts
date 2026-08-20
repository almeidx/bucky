import { nowIso } from "../../shared/modelDefaults.js";
import type { TransferItem } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";

export function startUploadTransfer(
  transfer: TransferItem,
  bytesTotal: number,
  timestamp = nowIso(),
): void {
  transfer.status = "running";
  transfer.startedAt = timestamp;
  transfer.attempts += 1;
  transfer.bytesDone = 0;
  transfer.bytesTotal = bytesTotal;
  transfer.message = "Uploading.";
}

export function addUploadTransferProgress(transfer: TransferItem, bytes: number): void {
  transfer.bytesDone += bytes;
}

export function completeSkippedUploadTransfer(
  transfer: TransferItem,
  message: string,
  timestamp = nowIso(),
): void {
  transfer.status = "skipped";
  transfer.message = message;
  transfer.completedAt = timestamp;
}

export function completeCanceledUploadTransfer(
  transfer: TransferItem,
  message = "Canceled.",
  timestamp = nowIso(),
): void {
  transfer.status = "canceled";
  transfer.message = message;
  transfer.completedAt = timestamp;
}

export function completeSucceededUploadTransfer(
  transfer: TransferItem,
  bytesDone: number,
  timestamp = nowIso(),
): void {
  transfer.status = "succeeded";
  transfer.bytesDone = bytesDone;
  transfer.message = "Upload complete.";
  transfer.completedAt = timestamp;
}

export function failUploadTransfer(
  transfer: TransferItem,
  error: unknown,
  timestamp = nowIso(),
): void {
  transfer.status = "failed";
  transfer.error = normalizeError(error, "upload object");
  transfer.message = transfer.error.message;
  transfer.completedAt = timestamp;
}
