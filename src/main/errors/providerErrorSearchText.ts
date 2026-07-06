export function providerErrorSearchText(error: unknown): string {
  const parts: string[] = [];
  collectProviderErrorText(error, parts, new Set(), 0);
  return parts.join(" ").toLowerCase();
}

const PROVIDER_ERROR_TEXT_KEYS = [
  "name",
  "message",
  "Code",
  "code",
  "Header",
  "Value",
  "$metadata",
  "$response",
  "cause",
] as const;

function collectProviderErrorText(
  value: unknown,
  parts: string[],
  seen: Set<object>,
  depth: number,
): void {
  if (parts.length > 200 || depth > 4) {
    return;
  }
  if (typeof value === "string") {
    parts.push(value);
    return;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    parts.push(String(value));
    return;
  }
  if (!value || typeof value !== "object") {
    return;
  }
  if (seen.has(value)) {
    return;
  }
  seen.add(value);
  if (value instanceof Error) {
    parts.push(value.name, value.message);
    collectProviderErrorText(value.cause, parts, seen, depth + 1);
  }
  const record = value as Record<string, unknown>;
  for (const key of PROVIDER_ERROR_TEXT_KEYS) {
    collectProviderErrorProperty(record, key, parts, seen, depth);
  }
  const knownKeys = new Set<string>(PROVIDER_ERROR_TEXT_KEYS);
  for (const [key, entryValue] of Object.entries(record).slice(0, 64)) {
    if (knownKeys.has(key)) {
      continue;
    }
    parts.push(key);
    collectProviderErrorText(entryValue, parts, seen, depth + 1);
  }
}

function collectProviderErrorProperty(
  record: Record<string, unknown>,
  key: string,
  parts: string[],
  seen: Set<object>,
  depth: number,
): void {
  if (!(key in record)) {
    return;
  }
  let entryValue: unknown;
  try {
    entryValue = record[key];
  } catch {
    return;
  }
  parts.push(key);
  collectProviderErrorText(entryValue, parts, seen, depth + 1);
}
