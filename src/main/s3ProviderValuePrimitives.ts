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
