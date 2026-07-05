import { formatBytes } from "../../../../shared/model.js";
import type { OperationReport, TransferItem } from "../../../../shared/types.js";

export function formatOperationKind(kind: OperationReport["kind"]): string {
  return kind
    .split("-")
    .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
    .join(" ");
}

export function formatStatusLabel(status: string): string {
  return status.slice(0, 1).toUpperCase() + status.slice(1);
}

export function isCancelableReport(report: OperationReport): boolean {
  return report.status === "queued" || report.status === "running";
}

export function isRetryableReport(report: OperationReport): boolean {
  return report.retryable === true;
}

export function isCancelableTransfer(transfer: TransferItem): boolean {
  return transfer.status === "queued" || transfer.status === "running";
}

export function formatTransferByteProgress(transfer: TransferItem): string {
  if (transfer.bytesTotal === undefined) {
    const verb = transfer.kind === "upload" ? "uploaded" : "downloaded";
    return `${formatBytes(transfer.bytesDone)} ${verb}`;
  }
  return `${formatBytes(transfer.bytesDone)} / ${formatBytes(transfer.bytesTotal)}`;
}
