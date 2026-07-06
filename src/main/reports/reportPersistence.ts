import type { OperationReport } from "../../shared/types.js";
import { normalizeOperationReport } from "./reportPersistenceNormalization.js";

export const RECENT_REPORT_LIMIT = 20;

export function isTerminalOperationReport(report: OperationReport): boolean {
  return (
    report.status === "succeeded" ||
    report.status === "failed" ||
    report.status === "canceled" ||
    report.status === "skipped"
  );
}

export function mergeRecentReports(
  liveReports: readonly unknown[],
  persistedReports: readonly unknown[],
  limit = RECENT_REPORT_LIMIT,
): OperationReport[] {
  const reportsById = new Map<string, OperationReport>();
  for (const report of [...liveReports, ...persistedReports]) {
    const normalized = normalizeOperationReport(report);
    if (normalized && isTerminalOperationReport(normalized) && !reportsById.has(normalized.id)) {
      reportsById.set(normalized.id, normalized);
    }
  }
  return [...reportsById.values()].slice(0, limit);
}

export function reportDrawerItems(
  liveReports: readonly unknown[],
  persistedReports: readonly unknown[],
  limit = RECENT_REPORT_LIMIT,
): OperationReport[] {
  const reportsById = new Map<string, OperationReport>();
  for (const report of liveReports) {
    const normalized = normalizeOperationReport(report, { preserveRetryable: true });
    if (normalized) {
      reportsById.set(normalized.id, normalized);
    }
  }
  for (const report of persistedReports) {
    const normalized = normalizeOperationReport(report);
    if (normalized && isTerminalOperationReport(normalized) && !reportsById.has(normalized.id)) {
      reportsById.set(normalized.id, normalized);
    }
  }
  return [...reportsById.values()].slice(0, limit);
}

export function operationReportsEqual(left: OperationReport[], right: OperationReport[]): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}
