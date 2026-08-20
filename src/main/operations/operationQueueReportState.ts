import { createId, nowIso } from "../../shared/modelDefaults.js";
import type { NormalizedError, OperationDetail, OperationReport } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";

export function createQueuedOperationReport(
  kind: OperationReport["kind"],
  summary: string,
): OperationReport {
  return {
    id: createId<"OperationId">("op"),
    kind,
    status: "queued",
    createdAt: nowIso(),
    updatedAt: nowIso(),
    summary,
    itemCount: 0,
    succeeded: 0,
    failed: 0,
    canceled: 0,
    details: [],
  };
}

export function isTerminalOperationStatus(status: OperationReport["status"]): boolean {
  return (
    status === "succeeded" || status === "failed" || status === "canceled" || status === "skipped"
  );
}

export function markOperationReportRunning(report: OperationReport): boolean {
  if (report.status !== "queued") {
    return false;
  }
  report.status = "running";
  report.updatedAt = nowIso();
  return true;
}

export function addOperationReportDetail(
  report: OperationReport,
  detail: OperationDetail,
  hasRetryContext: boolean,
): void {
  report.details.push(detail);
  report.itemCount = report.details.length;
  report.succeeded = report.details.filter((item) => item.status === "succeeded").length;
  report.failed = report.details.filter((item) => item.status === "failed").length;
  report.canceled = report.details.filter((item) => item.status === "canceled").length;
  updateRetryableState(report, hasRetryContext);
  report.updatedAt = nowIso();
}

export function updateOperationReportSummary(report: OperationReport, summary: string): boolean {
  if (isTerminalOperationStatus(report.status)) {
    return false;
  }
  report.summary = summary;
  report.updatedAt = nowIso();
  return true;
}

export function finishOperationReport(
  report: OperationReport,
  hasRetryContext: boolean,
  options: { canceled?: boolean } = {},
): void {
  const skipped = report.details.filter((item) => item.status === "skipped").length;
  report.status =
    report.failed > 0
      ? "failed"
      : report.canceled > 0 || options.canceled
        ? "canceled"
        : report.succeeded === 0 && skipped > 0
          ? "skipped"
          : "succeeded";
  const verb = options.canceled ? "canceled" : "finished";
  report.summary = `${report.kind} ${verb}: ${report.succeeded} succeeded, ${report.failed} failed, ${report.canceled} canceled, ${skipped} skipped.`;
  updateRetryableState(report, hasRetryContext);
  report.updatedAt = nowIso();
}

export function failOperationReport(
  report: OperationReport,
  error: unknown,
  hasRetryContext: boolean,
  options: { countFailure?: boolean } = {},
): NormalizedError {
  const normalized = normalizeError(error, report.kind);
  report.status = "failed";
  if (options.countFailure ?? true) {
    report.failed += 1;
  }
  report.summary = normalized.message;
  updateRetryableState(report, hasRetryContext);
  report.updatedAt = nowIso();
  return normalized;
}

function updateRetryableState(report: OperationReport, hasRetryContext: boolean): void {
  if (
    report.status === "failed" &&
    hasRetryContext &&
    report.details.some((detail) => detail.status === "failed")
  ) {
    report.retryable = true;
    return;
  }
  delete report.retryable;
}
