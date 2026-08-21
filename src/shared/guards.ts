import type { ErrorCategory } from "./types.js";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export function isErrorCategory(value: unknown): value is ErrorCategory {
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
