import { SINGLE_COPY_LIMIT_BYTES } from "../../shared/constants.js";
import { isRecord } from "../../shared/guards.js";

export function normalizeMultipartCopyThresholdBytes(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 1) {
    return SINGLE_COPY_LIMIT_BYTES;
  }
  return Math.min(SINGLE_COPY_LIMIT_BYTES, Math.floor(value));
}

export function normalizeAdapterContinuationToken(value: unknown): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error("Continuation token must be a non-empty string.");
  }
  return value.trim();
}

export { isRecord };
