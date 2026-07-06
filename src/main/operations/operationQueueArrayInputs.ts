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
