import { normalizeOptionalProviderString, providerString } from "./s3ProviderValuePrimitives.js";

export { commonPrefixToRow, objectToRow } from "./s3ProviderRows.js";
export {
  dateToIsoString,
  normalizeOptionalHeaderValue,
  normalizeOptionalProviderString,
  providerContinuationToken,
  providerNonNegativeNumber,
  providerString,
} from "./s3ProviderValuePrimitives.js";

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
