import { createId, nowIso } from "../../shared/modelDefaults.js";
import type {
  ConnectionId,
  OperationDetail,
  OperationId,
  TransferItem,
} from "../../shared/types.js";

export interface ByteProgress {
  done: number;
  total?: number;
}

export function createQueuedTransfer(
  operationId: OperationId,
  kind: TransferItem["kind"],
  connectionId: ConnectionId,
  bucket: string,
  key: string,
): TransferItem {
  return {
    id: createId<"TransferId">("transfer"),
    operationId,
    kind,
    status: "queued",
    connectionId,
    bucket,
    key,
    bytesDone: 0,
    attempts: 0,
    message: "Queued.",
  };
}

export function completeSkippedTransfer(
  transfer: TransferItem,
  message: string,
  timestamp = nowIso(),
): void {
  transfer.status = "skipped";
  transfer.message = message;
  transfer.completedAt = timestamp;
}

export function completeCanceledTransfer(
  transfer: TransferItem,
  message = "Canceled.",
  timestamp = nowIso(),
): void {
  transfer.status = "canceled";
  transfer.message = message;
  transfer.completedAt = timestamp;
}

export function markTransferCanceled(transfer: TransferItem, message: string): boolean {
  if (isTerminalTransferStatus(transfer.status)) {
    return false;
  }
  transfer.status = "canceled";
  transfer.message = message;
  transfer.completedAt = nowIso();
  return true;
}

export function transferByteProgress(
  transfers: TransferItem[],
  operationId: OperationId,
  kind: TransferItem["kind"],
): ByteProgress {
  const matchingTransfers = transfers.filter(
    (transfer) => transfer.operationId === operationId && transfer.kind === kind,
  );
  const done = matchingTransfers.reduce((total, transfer) => total + transfer.bytesDone, 0);
  const knownTotals = matchingTransfers
    .map((transfer) => transfer.bytesTotal)
    .filter((value): value is number => value !== undefined);
  const total =
    matchingTransfers.length > 0 && knownTotals.length === matchingTransfers.length
      ? knownTotals.reduce((sum, value) => sum + value, 0)
      : undefined;
  return { done, total };
}

export function operationDetailStatusForTransfer(
  transfer: TransferItem,
): OperationDetail["status"] {
  if (transfer.status === "succeeded") {
    return "succeeded";
  }
  if (transfer.status === "skipped") {
    return "skipped";
  }
  if (transfer.status === "canceled") {
    return "canceled";
  }
  return "failed";
}

export function queuedCancelMessage(kind: TransferItem["kind"]): string {
  return kind === "upload"
    ? "Canceled before upload started."
    : "Canceled before download started.";
}

function isTerminalTransferStatus(status: TransferItem["status"]): boolean {
  return (
    status === "succeeded" || status === "failed" || status === "canceled" || status === "skipped"
  );
}
