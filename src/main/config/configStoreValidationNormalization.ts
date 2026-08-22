import type { ValidationResult } from "../../shared/types.js";
import {
  normalizeOptionalString,
  normalizeOptionalTimestamp,
} from "./configStoreNormalizationPrimitives.js";
import { normalizeRestoredError } from "../errors/normalizedErrorRestore.js";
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
