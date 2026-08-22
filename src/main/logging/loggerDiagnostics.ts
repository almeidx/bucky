import { nowIso } from "../../shared/modelDefaults.js";
import type { DiagnosticEntry } from "../../shared/types.js";
import { normalizeHttpStatus, normalizeNonNegativeInteger } from "../normalization.js";
import { redact, redactOptionalText, redactUrl } from "../security/redaction.js";

export function normalizeDiagnosticEntry(
  entry: Omit<DiagnosticEntry, "id" | "at">,
): DiagnosticEntry {
  return {
    id: `diag_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`,
    at: nowIso(),
    connectionId: entry.connectionId,
    bucket: redactOptionalText(entry.bucket),
    operation: redactString(entry.operation),
    endpoint: redactOptionalUrl(entry.endpoint),
    region: redactOptionalText(entry.region),
    httpStatus: normalizeHttpStatus(entry.httpStatus),
    providerRequestId: redactOptionalText(entry.providerRequestId),
    retryCount: normalizeNonNegativeInteger(entry.retryCount),
    durationMs: normalizeNonNegativeNumber(entry.durationMs),
    message: redactString(entry.message),
    raw: redactOptionalText(entry.raw),
  };
}

function redactString(value: unknown): string {
  return typeof value === "string" ? redact(value) : "";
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

function normalizeNonNegativeNumber(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return undefined;
  }
  return value;
}
