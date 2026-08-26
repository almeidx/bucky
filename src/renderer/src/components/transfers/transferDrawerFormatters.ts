import { formatBytes } from "../../../../shared/modelFormatting.js";
import type { OperationReport, TransferItem, TransferStatus } from "../../../../shared/types.js";

export type StatusBadgeVariant = "default" | "destructive" | "outline" | "secondary";

export function formatOperationKind(kind: OperationReport["kind"]): string {
  return kind
    .split("-")
    .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
    .join(" ");
}

export function formatStatusLabel(status: string): string {
  return status.slice(0, 1).toUpperCase() + status.slice(1);
}

export function statusBadgeVariant(status: TransferStatus): StatusBadgeVariant {
  if (status === "failed") {
    return "destructive";
  }
  if (status === "succeeded") {
    return "default";
  }
  if (status === "running" || status === "canceling") {
    return "secondary";
  }
  return "outline";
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
    return `${formatBytes(Math.max(0, transfer.bytesDone))} ${verb}`;
  }
  const total = Math.max(0, transfer.bytesTotal);
  const completed = Math.min(total, Math.max(0, transfer.bytesDone));
  return `${formatBytes(completed)} of ${formatBytes(total)}`;
}
