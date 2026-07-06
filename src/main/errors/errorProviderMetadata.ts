export function responseHeader(response: unknown, name: string): string | undefined {
  const headers =
    typeof response === "object" && response && "headers" in response
      ? (response as { headers?: Record<string, unknown> }).headers
      : undefined;
  if (!headers) {
    return undefined;
  }
  const normalizedName = name.toLowerCase();
  for (const [headerName, value] of Object.entries(headers)) {
    if (headerName.toLowerCase() === normalizedName) {
      return normalizeHeaderValue(value);
    }
  }
  return undefined;
}

function normalizeHeaderValue(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const normalized = normalizeOptionalString(item);
      if (normalized) {
        return normalized;
      }
    }
    return undefined;
  }
  return normalizeOptionalString(value);
}

export function normalizeHttpStatus(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 100 || value > 599) {
    return undefined;
  }
  return value;
}

export function normalizeRetryCountFromAttempts(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    return undefined;
  }
  return Math.max(0, value - 1);
}

export function normalizeRequestId(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value !== "string") {
      continue;
    }
    const trimmed = value.trim();
    if (trimmed) {
      return trimmed;
    }
  }
  return undefined;
}

export function normalizeOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
