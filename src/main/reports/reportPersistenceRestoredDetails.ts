import type { OperationDetail } from "../../shared/types.js";
import { redact } from "../security/redaction.js";
import { normalizeRestoredError } from "./reportPersistenceRestoredErrors.js";

export function normalizeOperationDetails(input: unknown): OperationDetail[] {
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
    error: normalizeRestoredError(detail.error),
  };
}

function isOperationDetailStatus(value: unknown): value is OperationDetail["status"] {
  return value === "succeeded" || value === "failed" || value === "skipped" || value === "canceled";
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function redactString(value: string): string {
  return redact(value);
}

function redactText(value: unknown): string {
  return typeof value === "string" ? redact(value.trim()) : "";
}
