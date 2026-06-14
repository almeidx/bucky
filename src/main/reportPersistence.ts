import type {
  ErrorCategory,
  NormalizedError,
  OperationDetail,
  OperationId,
  OperationKind,
  OperationReport,
  OperationStatus,
} from "../shared/types.js";
import { redact } from "./redaction.js";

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

function normalizeOperationReport(
  input: unknown,
  options: { preserveRetryable?: boolean } = {},
): OperationReport | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return undefined;
  }
  const report = input as Partial<OperationReport>;
  const id = normalizeOperationId(report.id);
  if (!id || !isOperationKind(report.kind) || !isOperationStatus(report.status)) {
    return undefined;
  }
  const details = normalizeOperationDetails(report.details);
  const aggregateCounts = {
    itemCount: normalizeCount(report.itemCount),
    succeeded: normalizeCount(report.succeeded),
    failed: normalizeCount(report.failed),
    canceled: normalizeCount(report.canceled),
  };
  const detailCounts =
    details.length > 0 ? detailBackedCounts(details, aggregateCounts) : aggregateCounts;
  const status =
    details.length > 0
      ? statusForDetails(report.status, details, detailCounts, aggregateCounts)
      : report.status;
  const normalized: OperationReport = {
    id,
    kind: report.kind,
    status,
    createdAt: normalizeTimestamp(report.createdAt),
    updatedAt: normalizeTimestamp(report.updatedAt),
    summary: redactText(report.summary),
    ...detailCounts,
    details,
  };
  if (
    options.preserveRetryable &&
    report.retryable === true &&
    normalized.status === "failed" &&
    normalized.details.some((detail) => detail.status === "failed")
  ) {
    normalized.retryable = true;
  }
  return normalized;
}

function statusForDetails(
  restoredStatus: OperationStatus,
  details: OperationDetail[],
  counts: { succeeded: number; failed: number; canceled: number },
  aggregateCounts: { itemCount: number },
): OperationStatus {
  if (!isTerminalOperationStatus(restoredStatus)) {
    return restoredStatus;
  }
  const skipped = details.filter((detail) => detail.status === "skipped").length;
  if (counts.failed > 0) {
    return "failed";
  }
  if (
    counts.canceled > 0 ||
    (restoredStatus === "canceled" && aggregateCounts.itemCount === details.length)
  ) {
    return "canceled";
  }
  if (counts.succeeded === 0 && skipped > 0) {
    return "skipped";
  }
  return "succeeded";
}

function isTerminalOperationStatus(status: OperationStatus): boolean {
  return (
    status === "succeeded" || status === "failed" || status === "canceled" || status === "skipped"
  );
}

function detailBackedCounts(
  details: OperationDetail[],
  aggregateCounts: { itemCount: number; failed: number; canceled: number },
): { itemCount: number; succeeded: number; failed: number; canceled: number } {
  const detailFailed = details.filter((detail) => detail.status === "failed").length;
  const detailCanceled = details.filter((detail) => detail.status === "canceled").length;
  const preserveOperationLevelCounts = aggregateCounts.itemCount === details.length;
  return {
    itemCount: details.length,
    succeeded: details.filter((detail) => detail.status === "succeeded").length,
    failed: preserveOperationLevelCounts
      ? Math.max(detailFailed, aggregateCounts.failed)
      : detailFailed,
    canceled: preserveOperationLevelCounts
      ? Math.max(detailCanceled, aggregateCounts.canceled)
      : detailCanceled,
  };
}

function normalizeOperationDetails(input: unknown): OperationDetail[] {
  if (!Array.isArray(input)) {
    return [];
  }
  return input
    .map(normalizeOperationDetail)
    .filter((detail): detail is OperationDetail => Boolean(detail));
}

function normalizeOperationDetail(input: unknown): OperationDetail | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return undefined;
  }
  const detail = input as Partial<OperationDetail>;
  if (!isOperationDetailStatus(detail.status) || !isNonEmptyString(detail.key)) {
    return undefined;
  }
  return {
    key: redactString(detail.key),
    targetKey: isNonEmptyString(detail.targetKey) ? redactString(detail.targetKey) : undefined,
    status: detail.status,
    message: redactText(detail.message),
    error: normalizeError(detail.error),
  };
}

function normalizeError(input: unknown): NormalizedError | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return undefined;
  }
  const error = input as Partial<NormalizedError>;
  const title = normalizeRequiredRedactedString(error.title);
  const message = normalizeRequiredRedactedString(error.message);
  const hint = normalizeRequiredRedactedString(error.hint);
  if (!isErrorCategory(error.category) || !title || !message || !hint) {
    return undefined;
  }
  return {
    category: error.category,
    title,
    message,
    hint,
    redactedDetail: normalizeOptionalRedactedString(error.redactedDetail),
    httpStatus: normalizeHttpStatus(error.httpStatus),
    providerRequestId: normalizeOptionalRedactedString(error.providerRequestId),
    retryCount: normalizeRetryCount(error.retryCount),
    correctRegion: normalizeOptionalRedactedString(error.correctRegion),
  };
}

function isOperationKind(value: unknown): value is OperationKind {
  return (
    value === "download" ||
    value === "upload" ||
    value === "delete" ||
    value === "copy" ||
    value === "rename" ||
    value === "tag-edit" ||
    value === "metadata-rewrite"
  );
}

function isOperationStatus(value: unknown): value is OperationStatus {
  return (
    value === "queued" ||
    value === "running" ||
    value === "canceling" ||
    value === "succeeded" ||
    value === "failed" ||
    value === "canceled" ||
    value === "skipped"
  );
}

function isOperationDetailStatus(value: unknown): value is OperationDetail["status"] {
  return value === "succeeded" || value === "failed" || value === "skipped" || value === "canceled";
}

function isErrorCategory(value: unknown): value is ErrorCategory {
  return (
    value === "access-denied" ||
    value === "not-found" ||
    value === "signature" ||
    value === "credentials-unavailable" ||
    value === "session-expired" ||
    value === "region-mismatch" ||
    value === "throttling" ||
    value === "clock-skew" ||
    value === "network" ||
    value === "tls" ||
    value === "invalid-object-state" ||
    value === "precondition-failed" ||
    value === "partial-batch" ||
    value === "unknown"
  );
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function normalizeOperationId(value: unknown): OperationId | undefined {
  return typeof value === "string" && value.trim() ? (value.trim() as OperationId) : undefined;
}

function normalizeTimestamp(value: unknown): string {
  if (typeof value !== "string") {
    return new Date().toISOString();
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return new Date().toISOString();
  }
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : new Date().toISOString();
}

function redactString(value: string): string {
  return redact(value);
}

function redactText(value: unknown): string {
  return typeof value === "string" ? redact(value.trim()) : "";
}

function normalizeRequiredRedactedString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? redact(value.trim()) : undefined;
}

function normalizeOptionalRedactedString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? redact(value.trim()) : undefined;
}

function normalizeHttpStatus(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 100 || value > 599) {
    return undefined;
  }
  return value;
}

function normalizeRetryCount(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    return undefined;
  }
  return value;
}

function normalizeCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}
