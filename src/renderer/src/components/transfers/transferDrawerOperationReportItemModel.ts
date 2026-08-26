import { escapeKeyForDisplay } from "../../../../shared/modelObjectRows.js";
import type { OperationDetail, OperationReport } from "../../../../shared/types.js";
import { formatTimestamp } from "../../formatters.js";
import {
  formatOperationKind,
  formatStatusLabel,
  isCancelableReport,
  isRetryableReport,
  statusBadgeVariant,
  type StatusBadgeVariant,
} from "./transferDrawerFormatters.js";

export interface OperationReportItemModel {
  cancelAction?: { ariaLabel: string; title: string };
  details: OperationReportDetailModel[];
  metadata: string;
  retryAction?: { ariaLabel: string; title: string };
  statusLabel: string;
  statusVariant: StatusBadgeVariant;
  summary?: string;
  title: string;
}

export interface OperationReportDetailModel {
  hint?: string;
  key: string;
  statusLabel: string;
  message: string;
  statusVariant: StatusBadgeVariant;
  targetLabel: string;
}

export function buildOperationReportItemModel(report: OperationReport): OperationReportItemModel {
  const operationKind = formatOperationKind(report.kind);
  const operationLabel = operationKind.toLowerCase();
  return {
    cancelAction: isCancelableReport(report)
      ? {
          ariaLabel: `Cancel ${operationLabel} operation`,
          title: "Cancel operation",
        }
      : undefined,
    details: orderedOperationDetails(report.details).map((detail) =>
      operationReportDetailModel(report, detail),
    ),
    metadata: formatOperationReportMetadata(report),
    retryAction: isRetryableReport(report)
      ? {
          ariaLabel: `Retry ${operationLabel} operation`,
          title: "Retry failed operation items",
        }
      : undefined,
    statusLabel: formatStatusLabel(report.status),
    statusVariant: statusBadgeVariant(report.status),
    summary: usefulOperationReportSummary(report),
    title: operationKind,
  };
}

function operationReportDetailModel(
  report: OperationReport,
  detail: OperationDetail,
): OperationReportDetailModel {
  return {
    hint: detail.error?.hint,
    key: `${report.id}:${detail.key}:${detail.targetKey ?? ""}`,
    statusLabel: formatStatusLabel(detail.status),
    message: detail.message,
    statusVariant: statusBadgeVariant(detail.status),
    targetLabel: detail.targetKey
      ? `${escapeKeyForDisplay(detail.key)} -> ${escapeKeyForDisplay(detail.targetKey)}`
      : escapeKeyForDisplay(detail.key),
  };
}

function orderedOperationDetails(details: readonly OperationDetail[]): OperationDetail[] {
  return details
    .map((detail, index) => ({ detail, index }))
    .sort(
      (left, right) =>
        operationDetailGroup(left.detail) - operationDetailGroup(right.detail) ||
        left.index - right.index,
    )
    .map(({ detail }) => detail);
}

function operationDetailGroup(detail: OperationDetail): number {
  if (detail.status === "failed") {
    return 0;
  }
  if (detail.status === "canceled" || detail.status === "skipped") {
    return 1;
  }
  return 2;
}

function formatOperationReportMetadata(report: OperationReport): string {
  const skipped = Math.max(
    0,
    report.itemCount - report.succeeded - report.failed - report.canceled,
  );
  const counts = [
    formatCount(report.itemCount, "item"),
    ...(
      [
        [report.succeeded, "succeeded"],
        [report.failed, "failed"],
        [report.canceled, "canceled"],
        [skipped, "skipped"],
      ] as const
    ).flatMap(([count, label]) => (count > 0 ? [`${count} ${label}`] : [])),
  ];
  return `${counts.join(" · ")} · Updated ${formatTimestamp(report.updatedAt)} UTC`;
}

function formatCount(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function usefulOperationReportSummary(report: OperationReport): string | undefined {
  const summary = report.summary.trim();
  if (!summary) {
    return undefined;
  }
  const kind = report.kind.replaceAll("-", " ");
  const skipped = Math.max(
    0,
    report.itemCount - report.succeeded - report.failed - report.canceled,
  );
  const genericTerminalSummaries = ["finished", "canceled"].map(
    (verb) =>
      `${kind} ${verb}: ${report.succeeded} succeeded, ${report.failed} failed, ${report.canceled} canceled, ${skipped} skipped.`,
  );
  const genericStateSummaries = [
    `${kind} queued.`,
    `${kind} running.`,
    `${kind} report.`,
    "Cancel requested.",
  ];
  const genericTerminalStateSummaries = [
    "completed",
    "finished",
    "canceled",
    "succeeded",
    "failed",
  ].map((state) => `${kind} ${state}.`);
  const genericAttentionSummary = `${report.failed} ${kind}${report.failed === 1 ? "" : "s"} ${report.failed === 1 ? "needs" : "need"} attention.`;
  const normalizedSummary = summary.toLocaleLowerCase();
  return [
    ...genericTerminalSummaries,
    ...genericStateSummaries,
    ...genericTerminalStateSummaries,
    genericAttentionSummary,
  ].some((generic) => generic.toLocaleLowerCase() === normalizedSummary)
    ? undefined
    : summary;
}
