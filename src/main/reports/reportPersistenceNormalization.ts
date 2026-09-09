import { REPORT_DETAIL_PREVIEW_LIMIT } from "../../shared/constants.js";
import type {
  OperationId,
  OperationKind,
  OperationReport,
  OperationStatus,
} from "../../shared/types.js";
import { detailBackedCounts, statusForDetails } from "./reportPersistenceDetailCounts.js";
import { normalizeOperationDetails } from "./reportPersistenceRestoredDetails.js";
import { redactText } from "../security/redaction.js";

export function normalizeOperationReport(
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
  const details = normalizeOperationDetails(
    report.detailsArchived === true && Array.isArray(report.details)
      ? report.details.slice(0, REPORT_DETAIL_PREVIEW_LIMIT)
      : report.details,
  );
  const aggregateCounts = {
    itemCount: normalizeCount(report.itemCount),
    succeeded: normalizeCount(report.succeeded),
    failed: normalizeCount(report.failed),
    canceled: normalizeCount(report.canceled),
  };
  const detailCounts =
    details.length > 0 && report.detailsArchived !== true
      ? detailBackedCounts(details, aggregateCounts)
      : aggregateCounts;
  const status =
    details.length > 0 && report.detailsArchived !== true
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
  if (report.detailsArchived === true) normalized.detailsArchived = true;
  if (
    options.preserveRetryable &&
    report.retryable === true &&
    normalized.status === "failed" &&
    normalized.failed > 0
  ) {
    normalized.retryable = true;
  }
  return normalized;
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

function normalizeCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}
