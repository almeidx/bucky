import { DEFAULT_PRESIGN_SECONDS, MAX_SIGV4_PRESIGN_SECONDS } from "../../shared/constants.js";
import type { ConnectionId } from "../../shared/types.js";

export const INVALID_REQUEST_ID_ERROR = "Request id must be a non-empty string.";
export const INVALID_CONTINUATION_TOKEN_ERROR = "Continuation token must be a non-empty string.";

export function normalizeConnectionId(value: unknown): ConnectionId {
  return normalizeRequiredString(value, "Connection id") as ConnectionId;
}

export function normalizeBucketName(value: unknown): string {
  return normalizeRequiredString(value, "Bucket");
}

export function normalizeRequiredRequestId(value: unknown): string {
  return normalizeRequiredId(value, INVALID_REQUEST_ID_ERROR);
}

export function normalizeRequiredPath(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Path must be a string.");
  }
  return value;
}

export function normalizeRequiredString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} must not be empty.`);
  }
  return trimmed;
}

export function normalizeRequiredObjectKey(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Object key must be a string.");
  }
  return value;
}

export function normalizePresignExpiry(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_PRESIGN_SECONDS;
  }
  return Math.max(1, Math.min(Math.floor(parsed), MAX_SIGV4_PRESIGN_SECONDS));
}

export function normalizeOptionalRequestId(value: unknown): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  return normalizeRequiredRequestId(value);
}

export function normalizeOptionalContinuationToken(value: unknown): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new Error(INVALID_CONTINUATION_TOKEN_ERROR);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(INVALID_CONTINUATION_TOKEN_ERROR);
  }
  return trimmed;
}

export function normalizeRequiredPrefix(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Prefix must be a string.");
  }
  return value;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function normalizeRequiredId(value: unknown, message: string): string {
  if (typeof value !== "string") {
    throw new Error(message);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(message);
  }
  return trimmed;
}
