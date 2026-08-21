import type { RemoteConflictPolicy } from "../../shared/types.js";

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

export function normalizeObjectKey(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Object key must be a string.");
  }
  if (value.length === 0) {
    throw new Error("Object key must not be empty.");
  }
  return value;
}

export function normalizeDestinationObjectKey(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Destination object key must be a string.");
  }
  if (value.length === 0) {
    throw new Error("Destination object key must not be empty.");
  }
  return value;
}

export function normalizeRequiredPrefix(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  return value;
}

export function normalizeRequiredSourcePrefix(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Source prefix must be a string.");
  }
  if (value.length === 0) {
    throw new Error("Source prefix must not be empty.");
  }
  return value;
}

export function normalizeOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed || undefined;
}

export function normalizeOptionalPlanString(value: unknown, label: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  if (!value.trim()) {
    throw new Error(`${label} must not be empty.`);
  }
  return value;
}

export function normalizeOptionalObjectSize(value: unknown): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error("Object size must be a non-negative number.");
  }
  return value;
}

export function normalizeRequiredBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`${label} must be a boolean.`);
  }
  return value;
}

export function normalizeRemoteConflictPolicy(value: unknown): RemoteConflictPolicy {
  if (value !== "overwrite" && value !== "skip" && value !== "cancel") {
    throw new Error("Remote conflict policy is invalid.");
  }
  return value;
}
