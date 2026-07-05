export interface StringRecordOptions {
  rejectEmptyKeys: boolean;
  trimKeys?: boolean;
  caseInsensitiveKeys?: boolean;
  normalizeKey?(key: string): string;
}

export function normalizeStringRecord(
  value: unknown,
  label: string,
  options: StringRecordOptions,
): Record<string, string> {
  if (!isRecord(value)) {
    throw new Error(`${label} must be an object.`);
  }
  const seenKeys = new Set<string>();
  const entries = Object.entries(value).map(([key, entryValue]) => {
    if (typeof entryValue !== "string") {
      throw new Error(`${label} values must be strings.`);
    }
    const trimmedKey = options.trimKeys ? key.trim() : key;
    const normalizedKey = options.normalizeKey ? options.normalizeKey(trimmedKey) : trimmedKey;
    if (options.rejectEmptyKeys && !normalizedKey) {
      throw new Error(`${label} keys must not be empty.`);
    }
    const comparableKey = options.caseInsensitiveKeys ? normalizedKey.toLowerCase() : normalizedKey;
    if (comparableKey && seenKeys.has(comparableKey)) {
      throw new Error(`${label} keys are case-insensitive and must be unique.`);
    }
    seenKeys.add(comparableKey);
    return [normalizedKey, entryValue] as const;
  });
  return Object.fromEntries(entries);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
