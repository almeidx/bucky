import { type _Object, type CommonPrefix } from "@aws-sdk/client-s3";
import { makeObjectRow } from "../../shared/model.js";
import { type ObjectRow } from "../../shared/types.js";

export interface NormalizedProviderTag {
  Key: string;
  Value: string;
}

export function providerStringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const entries: [string, string][] = [];
  const seen = new Set<string>();
  for (const [key, entryValue] of Object.entries(value as Record<string, unknown>)) {
    const normalizedKey = key.trim();
    const duplicateKey = seen.has(normalizedKey.toLowerCase());
    if (normalizedKey && !duplicateKey && typeof entryValue === "string") {
      seen.add(normalizedKey.toLowerCase());
      entries.push([normalizedKey, entryValue]);
    }
  }
  return Object.fromEntries(entries);
}

export function providerTagSet(tags: unknown): NormalizedProviderTag[] {
  if (!Array.isArray(tags)) {
    return [];
  }
  const normalized: NormalizedProviderTag[] = [];
  for (const tag of tags) {
    if (!isRecord(tag)) {
      continue;
    }
    const key = providerString(tag.Key);
    if (!key?.trim()) {
      continue;
    }
    const value = tag.Value === undefined ? "" : providerString(tag.Value);
    if (value === undefined) {
      continue;
    }
    normalized.push({ Key: key, Value: value });
  }
  return normalized;
}

export function definedChecksum(
  input: Record<string, unknown>,
): Record<string, string> | undefined {
  const entries = Object.entries(input).flatMap(([key, value]) => {
    const normalized = normalizeOptionalProviderString(value);
    return normalized ? [[key, normalized]] : [];
  });
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export function commonPrefixToRow(
  prefix: CommonPrefix,
  currentPrefix: string,
): ObjectRow | undefined {
  const key = providerString(prefix.Prefix);
  if (!key || key === currentPrefix) {
    return undefined;
  }
  return makeObjectRow({
    key,
    prefix: currentPrefix,
    type: "prefix",
  });
}

export function objectToRow(object: _Object, currentPrefix: string): ObjectRow | undefined {
  const key = providerString(object.Key);
  if (!key) {
    return undefined;
  }
  const size = providerNonNegativeNumber(object.Size);
  if (key === currentPrefix && currentPrefix.endsWith("/") && size === 0) {
    return undefined;
  }
  return makeObjectRow({
    key,
    prefix: currentPrefix,
    type: key.endsWith("/") && size === 0 ? "folder-marker" : "object",
    size,
    lastModified: dateToIsoString(object.LastModified),
    etag: normalizeOptionalProviderString(object.ETag),
    storageClass: normalizeOptionalProviderString(object.StorageClass),
  });
}

export function providerString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export function normalizeOptionalProviderString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed || undefined;
}

export function normalizeOptionalHeaderValue(value: unknown): string | undefined {
  return normalizeOptionalProviderString(value);
}

export function providerContinuationToken(value: unknown): string | undefined {
  const token = providerString(value)?.trim();
  return token ? token : undefined;
}

export function providerNonNegativeNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

export function dateToIsoString(value: unknown): string | undefined {
  if (!(value instanceof Date) || !Number.isFinite(value.getTime())) {
    return undefined;
  }
  return value.toISOString();
}
