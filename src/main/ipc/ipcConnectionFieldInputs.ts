import { PROVIDER_TEMPLATES } from "../../shared/providerTemplates.js";
import type { AddressingMode, ProviderTemplateId } from "../../shared/types.js";

const INVALID_PROVIDER_ERROR = "Connection provider is not supported.";
const INVALID_ADDRESSING_ERROR = "Connection addressing mode is not supported.";
const INVALID_PINNED_BUCKETS_ERROR = "Pinned buckets must be an array.";
const INVALID_PINNED_BUCKET_ERROR = "Pinned bucket names must be non-empty strings.";

export function normalizeConnectionMetadataString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} must not be empty.`);
  }
  return trimmed;
}

export function normalizeOptionalConnectionMetadataString(
  value: unknown,
  label: string,
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  return value.trim() ? value : undefined;
}

export function normalizeProviderTemplateId(value: unknown): ProviderTemplateId {
  if (typeof value === "string" && PROVIDER_TEMPLATES.some((template) => template.id === value)) {
    return value as ProviderTemplateId;
  }
  throw new Error(INVALID_PROVIDER_ERROR);
}

export function normalizeAddressingMode(value: unknown): AddressingMode {
  if (value === "path" || value === "virtual") {
    return value;
  }
  throw new Error(INVALID_ADDRESSING_ERROR);
}

export function normalizePinnedBuckets(value: unknown): string[] {
  if (!Array.isArray(value)) {
    throw new Error(INVALID_PINNED_BUCKETS_ERROR);
  }
  const buckets: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string" || !item.trim()) {
      throw new Error(INVALID_PINNED_BUCKET_ERROR);
    }
    const bucket = item.trim();
    if (!seen.has(bucket)) {
      seen.add(bucket);
      buckets.push(bucket);
    }
  }
  return buckets;
}
