import { nowIso } from "../../shared/modelDefaults.js";
import type { TransferItem } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";

export function startDownloadTransfer(transfer: TransferItem, timestamp = nowIso()): void {
  transfer.status = "running";
  transfer.startedAt = timestamp;
  transfer.attempts += 1;
  transfer.message = "Downloading.";
}

export function recordDownloadTransferHead(
  transfer: TransferItem,
  bytesTotal: number | undefined,
): void {
  transfer.bytesTotal = bytesTotal;
}

export function recordDownloadTransferDestination(
  transfer: TransferItem,
  destination: string,
): void {
  transfer.destination = destination;
}

export function completeSkippedDownloadTransfer(
  transfer: TransferItem,
  message: string,
  timestamp = nowIso(),
): void {
  transfer.status = "skipped";
  transfer.message = message;
  transfer.completedAt = timestamp;
}

export function completeCanceledDownloadTransfer(
  transfer: TransferItem,
  message = "Canceled.",
  timestamp = nowIso(),
): void {
  transfer.status = "canceled";
  transfer.message = message;
  transfer.completedAt = timestamp;
}

export function completeSucceededDownloadTransfer(
  transfer: TransferItem,
  timestamp = nowIso(),
): void {
  transfer.status = "succeeded";
  transfer.message = "Download complete.";
  transfer.completedAt = timestamp;
}

export function failDownloadTransfer(
  transfer: TransferItem,
  error: unknown,
  timestamp = nowIso(),
): void {
  transfer.status = "failed";
  transfer.error = normalizeError(error, "download object");
  transfer.message = transfer.error.message;
  transfer.completedAt = timestamp;
}
