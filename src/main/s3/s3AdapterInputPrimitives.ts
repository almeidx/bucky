import { SINGLE_COPY_LIMIT_BYTES } from "../../shared/constants.js";

export function normalizeAdapterRequiredString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} must not be empty.`);
  }
  return trimmed;
}

export function normalizeRememberedRegionPart(value: unknown, label: "Bucket" | "Region"): string {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} must not be empty.`);
  }
  return trimmed;
}

export function normalizeMultipartCopyThresholdBytes(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 1) {
    return SINGLE_COPY_LIMIT_BYTES;
  }
  return Math.min(SINGLE_COPY_LIMIT_BYTES, Math.floor(value));
}

export function normalizeAdapterObjectKey(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Object key must be a string.");
  }
  if (value.length === 0) {
    throw new Error("Object key must not be empty.");
  }
  return value;
}

export function normalizeAdapterPrefix(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Prefix must be a string.");
  }
  return value;
}

export function normalizeAdapterContinuationToken(value: unknown): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error("Continuation token must be a non-empty string.");
  }
  return value.trim();
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
