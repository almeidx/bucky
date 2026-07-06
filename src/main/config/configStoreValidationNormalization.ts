import type { ErrorCategory, NormalizedError, ValidationResult } from "../../shared/types.js";
import {
  normalizeOptionalString,
  normalizeOptionalTimestamp,
} from "./configStoreNormalizationPrimitives.js";
import { redact } from "../security/redaction.js";

export function normalizeValidationResult(value: unknown): ValidationResult | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const validation = value as Partial<ValidationResult>;
  const checkedAt = normalizeOptionalTimestamp(validation.checkedAt);
  const message = normalizeOptionalString(validation.message);
  if (typeof validation.ok !== "boolean" || !checkedAt || !message) {
    return undefined;
  }
  const normalized: ValidationResult = {
    ok: validation.ok,
    checkedAt,
    message: redact(message),
  };
  const error = normalizeRestoredError(validation.error);
  if (error) {
    normalized.error = error;
  }
  return normalized;
}

function normalizeRestoredError(value: unknown): NormalizedError | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const error = value as Partial<NormalizedError>;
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

function normalizeOptionalRedactedString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? redact(value.trim()) : undefined;
}

function normalizeRequiredRedactedString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? redact(value.trim()) : undefined;
}

function normalizeHttpStatus(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 100 && value <= 599
    ? value
    : undefined;
}

function normalizeRetryCount(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : undefined;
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
