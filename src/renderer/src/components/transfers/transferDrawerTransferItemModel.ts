import type { TransferItem } from "../../../../shared/types.js";
import {
  formatStatusLabel,
  formatTransferByteProgress,
  isCancelableTransfer,
  statusBadgeVariant,
  type StatusBadgeVariant,
} from "./transferDrawerFormatters.js";

export type TransferLocalActionKind = "copy" | "open" | "reveal";

export interface TransferItemModel {
  cancelAction?: { ariaLabel: string };
  keyLabel: string;
  localActions: TransferLocalActionModel[];
  retryAction?: { ariaLabel: string };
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

export function buildTransferItemModel(transfer: TransferItem): TransferItemModel {
  return {
    cancelAction: isCancelableTransfer(transfer)
      ? { ariaLabel: `Cancel transfer ${transfer.key}` }
      : undefined,
    keyLabel: transfer.key,
    localActions: transferLocalActions(transfer),
    retryAction: transfer.status === "failed" ? { ariaLabel: `Retry ${transfer.key}` } : undefined,
    statusLabel: formatStatusLabel(transfer.status),
    statusVariant: statusBadgeVariant(transfer.status),
    summary: transferSummary(transfer),
  };
}

function transferSummary(transfer: TransferItem): string {
  const base = `${formatStatusLabel(transfer.status)} · ${formatTransferByteProgress(transfer)}`;
  return transfer.message ? `${base} · ${transfer.message}` : base;
}

function transferLocalActions(transfer: TransferItem): TransferLocalActionModel[] {
  if (!transfer.destination || transfer.status !== "succeeded") {
    return [];
  }
  return [
    {
      ariaLabel: `Reveal ${transfer.key}`,
      destination: transfer.destination,
      kind: "reveal",
      label: "Reveal",
    },
    {
      ariaLabel: `Open ${transfer.key}`,
      destination: transfer.destination,
      kind: "open",
      label: "Open",
    },
    {
      ariaLabel: `Copy local path for ${transfer.key}`,
      destination: transfer.destination,
      kind: "copy",
      label: "Copy",
    },
  ];
}
