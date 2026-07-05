import type { OperationDetail, OperationReport } from "../../../../shared/types.js";
import {
  formatOperationKind,
  formatStatusLabel,
  isCancelableReport,
  isRetryableReport,
} from "./transferDrawerFormatters.js";
import { visibleOperationDetails } from "./transferDrawerListState.js";

export interface OperationReportItemModel {
  cancelAction?: { ariaLabel: string; title: string };
  detailHiddenCount: number;
  details: OperationReportDetailModel[];
  retryAction?: { ariaLabel: string; title: string };
  statusDotClassName: string;
  summary: string;
  title: string;
}

export interface OperationReportDetailModel {
  hint?: string;
  key: string;
  statusDotClassName: string;
  statusLine: string;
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
    statusDotClassName: `status-dot ${report.status}`,
    summary: report.summary,
    title: `${operationKind} · ${report.status}`,
  };
}

function operationReportDetailModel(
  report: OperationReport,
  detail: OperationDetail,
): OperationReportDetailModel {
  return {
    hint: detail.error?.hint,
    key: `${report.id}:${detail.key}:${detail.targetKey ?? ""}`,
    statusDotClassName: `status-dot ${detail.status}`,
    statusLine: `${formatStatusLabel(detail.status)} · ${detail.message}`,
    targetLabel: detail.targetKey ? `${detail.key} -> ${detail.targetKey}` : detail.key,
  };
}
