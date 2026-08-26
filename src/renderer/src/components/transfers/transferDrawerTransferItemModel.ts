import type { TransferItem } from "../../../../shared/types.js";
import { escapeKeyForDisplay } from "../../../../shared/modelObjectRows.js";
import {
  formatStatusLabel,
  formatTransferByteProgress,
  isCancelableTransfer,
  statusBadgeVariant,
  type StatusBadgeVariant,
} from "./transferDrawerFormatters.js";

export type TransferLocalActionKind = "copy" | "open" | "reveal";

export interface TransferItemModel {
  cancelAction?: { ariaLabel: string; pendingLabel: string };
  keyLabel: string;
  localActions: TransferLocalActionModel[];
  moreActionsLabel?: string;
  retryAction?: { ariaLabel: string; pendingLabel: string };
  statusLabel: string;
  statusVariant: StatusBadgeVariant;
  summary: string;
}

export interface TransferLocalActionModel {
  ariaLabel: string;
  destination: string;
  kind: TransferLocalActionKind;
  label: string;
}

export function buildTransferItemModel(
  transfer: TransferItem,
  connectionDisplayName?: string,
): TransferItemModel {
  const keyLabel = escapeKeyForDisplay(transfer.key);
  const target = transferTargetLabel(transfer, keyLabel, connectionDisplayName);
  const localActions = transferLocalActions(transfer, target);
  const fileTransfer = transfer.kind === "download" || transfer.kind === "upload";
  return {
    cancelAction:
      fileTransfer && isCancelableTransfer(transfer)
        ? {
            ariaLabel: `Cancel ${transfer.kind} of ${target}`,
            pendingLabel: `Canceling ${transfer.kind} of ${target}`,
          }
        : undefined,
    keyLabel,
    localActions,
    moreActionsLabel:
      localActions.length > 1 ? `More actions for downloaded file ${target}` : undefined,
    retryAction:
      fileTransfer && (transfer.status === "failed" || transfer.status === "canceled")
        ? {
            ariaLabel: `Retry ${transfer.kind} of ${target}`,
            pendingLabel: `Retrying ${transfer.kind} of ${target}`,
          }
        : undefined,
    statusLabel: formatStatusLabel(transfer.status),
    statusVariant:
      transfer.status === "succeeded" ? "outline" : statusBadgeVariant(transfer.status),
    summary: transferSummary(transfer),
  };
}

function transferSummary(transfer: TransferItem): string {
  const parts = [
    transfer.kind === "upload" ? "Upload" : "Download",
    transfer.bucket,
    formatTransferByteProgress(transfer),
  ];
  if (transfer.attempts > 1) {
    parts.push(`Attempt ${transfer.attempts}`);
  }
  if (meaningfulTransferMessage(transfer.message)) {
    parts.push(escapeKeyForDisplay(transfer.message.trim()));
  }
  return parts.join(" · ");
}

function transferLocalActions(transfer: TransferItem, target: string): TransferLocalActionModel[] {
  if (transfer.kind !== "download" || !transfer.destination || transfer.status !== "succeeded") {
    return [];
  }
  return [
    {
      ariaLabel: `Open downloaded file for ${target}`,
      destination: transfer.destination,
      kind: "open",
      label: "Open",
    },
    {
      ariaLabel: `Reveal downloaded file for ${target} in folder`,
      destination: transfer.destination,
      kind: "reveal",
      label: "Reveal in folder",
    },
    {
      ariaLabel: `Copy local path for downloaded file ${target}`,
      destination: transfer.destination,
      kind: "copy",
      label: "Copy local path",
    },
  ];
}

function transferTargetLabel(
  transfer: TransferItem,
  keyLabel: string,
  connectionDisplayName: string | undefined,
): string {
  const s3Uri = `s3://${transfer.bucket}/${keyLabel}`;
  if (!connectionDisplayName) {
    return s3Uri;
  }
  return transfer.kind === "upload"
    ? `${s3Uri} to ${connectionDisplayName}`
    : `${s3Uri} from ${connectionDisplayName}`;
}

const GENERIC_TRANSFER_MESSAGES = new Set([
  "cancel requested",
  "canceled",
  "cancelled",
  "complete",
  "completed",
  "download complete",
  "downloading",
  "queued",
  "retry queued",
  "upload complete",
  "uploading",
]);

function meaningfulTransferMessage(message: string): boolean {
  const normalized = message
    .trim()
    .replace(/[.!]+$/u, "")
    .toLowerCase();
  return normalized.length > 0 && !GENERIC_TRANSFER_MESSAGES.has(normalized);
}
