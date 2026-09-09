import { createId, nowIso } from "../../shared/modelDefaults.js";
import type { NormalizedError, OperationDetail, OperationReport } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";

const reportDetailCounts = new WeakMap<OperationReport, { failed: number; skipped: number }>();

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
  const counts = reportDetailCounts.get(report) ?? { failed: 0, skipped: 0 };
  if (detail.status === "failed") counts.failed += 1;
  if (detail.status === "skipped") counts.skipped += 1;
  reportDetailCounts.set(report, counts);
  report.details.push(detail);
  report.itemCount += 1;
  if (detail.status === "succeeded") report.succeeded += 1;
  if (detail.status === "failed") report.failed += 1;
  if (detail.status === "canceled") report.canceled += 1;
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
  const skipped = reportDetailCounts.get(report)?.skipped ?? 0;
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
    (reportDetailCounts.get(report)?.failed ?? 0) > 0
  ) {
    report.retryable = true;
    return;
  }
  delete report.retryable;
}
