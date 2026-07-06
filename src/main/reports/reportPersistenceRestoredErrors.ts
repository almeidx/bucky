import type { ErrorCategory, NormalizedError } from "../../shared/types.js";
import { redact } from "../security/redaction.js";

export function normalizeRestoredError(input: unknown): NormalizedError | undefined {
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
