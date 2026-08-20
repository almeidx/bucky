import { nowIso } from "../../shared/modelDefaults.js";
import type { DiagnosticEntry } from "../../shared/types.js";
import { redact, redactUrl } from "../security/redaction.js";

export function normalizeDiagnosticEntry(
  entry: Omit<DiagnosticEntry, "id" | "at">,
): DiagnosticEntry {
  return {
    id: `diag_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`,
    at: nowIso(),
    connectionId: entry.connectionId,
    bucket: redactOptionalString(entry.bucket),
    operation: redactString(entry.operation),
    endpoint: redactOptionalUrl(entry.endpoint),
    region: redactOptionalString(entry.region),
    httpStatus: normalizeHttpStatus(entry.httpStatus),
    providerRequestId: redactOptionalString(entry.providerRequestId),
    retryCount: normalizeNonNegativeInteger(entry.retryCount),
    durationMs: normalizeNonNegativeNumber(entry.durationMs),
    message: redactString(entry.message),
    raw: redactOptionalString(entry.raw),
  };
}

function redactString(value: unknown): string {
  return typeof value === "string" ? redact(value) : "";
}

function redactOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  return redact(trimmed);
}

function redactOptionalUrl(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  return redactUrl(trimmed).replaceAll("%5BREDACTED%5D", "[REDACTED]");
}

function normalizeHttpStatus(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 100 || value > 599) {
    return undefined;
  }
  return value;
}

function normalizeNonNegativeInteger(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    return undefined;
  }
  return value;
}

function normalizeNonNegativeNumber(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return undefined;
  }
  return value;
}
