import type { OperationDetail, OperationReport } from "../../../../shared/types.js";
import {
  formatOperationKind,
  formatStatusLabel,
  isCancelableReport,
  isRetryableReport,
  statusBadgeVariant,
  type StatusBadgeVariant,
} from "./transferDrawerFormatters.js";
import { visibleOperationDetails } from "./transferDrawerListState.js";

export interface OperationReportItemModel {
  cancelAction?: { ariaLabel: string; title: string };
  detailHiddenCount: number;
  details: OperationReportDetailModel[];
  retryAction?: { ariaLabel: string; title: string };
  statusLabel: string;
  statusVariant: StatusBadgeVariant;
  summary: string;
  title: string;
}

export interface OperationReportDetailModel {
  hint?: string;
  key: string;
  statusLabel: string;
  statusLine: string;
  statusVariant: StatusBadgeVariant;
  targetLabel: string;
}

export function buildOperationReportItemModel(report: OperationReport): OperationReportItemModel {
  const operationKind = formatOperationKind(report.kind);
  const operationLabel = operationKind.toLowerCase();
  const details = visibleOperationDetails(report.details);
  return {
    cancelAction: isCancelableReport(report)
      ? {
          ariaLabel: `Cancel ${operationLabel} operation`,
          title: "Cancel operation",
        }
      : undefined,
    detailHiddenCount: details.hiddenCount,
    details: details.visibleItems.map((detail) => operationReportDetailModel(report, detail)),
    retryAction: isRetryableReport(report)
      ? {
          ariaLabel: `Retry ${operationLabel} operation`,
          title: "Retry failed operation items",
        }
      : undefined,
    statusLabel: formatStatusLabel(report.status),
    statusVariant: statusBadgeVariant(report.status),
    summary: report.summary,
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
    statusLine: `${formatStatusLabel(detail.status)} · ${detail.message}`,
    statusVariant: statusBadgeVariant(detail.status),
    targetLabel: detail.targetKey ? `${detail.key} -> ${detail.targetKey}` : detail.key,
  };
}
