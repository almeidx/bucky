export {
  normalizeDestinationObjectKey,
  normalizeObjectKey,
  normalizeOptionalObjectSize,
  normalizeOptionalPlanString,
  normalizeOptionalString,
  normalizeRequiredBoolean,
  normalizeRequiredPrefix,
  normalizeRequiredSourcePrefix,
  normalizeRequiredString,
} from "./operationQueueScalarInputs.js";

export function normalizeStringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array.`);
  }
  return value.map((item) => {
    if (typeof item !== "string") {
      throw new Error(`${label} must contain only strings.`);
    }
    return item;
  });
}

export function normalizePrefixArray(value: unknown, label: string): string[] {
  return normalizeStringArray(value, label).map((item) => {
    if (item.length === 0) {
      throw new Error(`${label} must not contain empty prefixes.`);
    }
    return item;
  });
}

export function normalizeObjectKeyArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array.`);
  }
  return value.map((item) => {
    if (typeof item !== "string") {
      throw new Error(`${label} must contain only strings.`);
    }
    if (item.length === 0) {
      throw new Error(`${label} must not contain empty object keys.`);
    }
    return item;
  });
}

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
