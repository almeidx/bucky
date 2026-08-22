import { isErrorCategory } from "../../shared/guards.js";
import type { NormalizedError } from "../../shared/types.js";
import { normalizeHttpStatus, normalizeNonNegativeInteger } from "../normalization.js";
import { redactOptionalText } from "../security/redaction.js";

/**
 * Rebuilds a `NormalizedError` from persisted JSON, redacting every string it
 * keeps. Returns undefined when the category or any of the three required
 * strings is missing.
 */
export function normalizeRestoredError(input: unknown): NormalizedError | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return undefined;
  }
  const error = input as Partial<NormalizedError>;
  const title = redactOptionalText(error.title);
  const message = redactOptionalText(error.message);
  const hint = redactOptionalText(error.hint);
  if (!isErrorCategory(error.category) || !title || !message || !hint) {
    return undefined;
  }
  return {
    category: error.category,
    title,
    message,
    hint,
    redactedDetail: redactOptionalText(error.redactedDetail),
    httpStatus: normalizeHttpStatus(error.httpStatus),
    providerRequestId: redactOptionalText(error.providerRequestId),
    retryCount: normalizeNonNegativeInteger(error.retryCount),
    correctRegion: redactOptionalText(error.correctRegion),
  };
}
