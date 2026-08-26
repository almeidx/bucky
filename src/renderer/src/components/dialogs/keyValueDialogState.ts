export function parseKeyValueLines(
  input: string,
  options: { normalizeKey?(key: string): string } = {},
): Record<string, string> {
  return Object.fromEntries(
    input
      .split(/\r?\n/u)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const delimiter = line.indexOf("=");
        const key = delimiter === -1 ? line : line.slice(0, delimiter).trim();
        const value = delimiter === -1 ? "" : line.slice(delimiter + 1).trim();
        return [options.normalizeKey ? options.normalizeKey(key) : key, value];
      }),
  );
}

export function formatKeyValueLines(input: Record<string, string>): string {
  return Object.entries(input)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
}

export function hasDuplicateKeyValueKeys(
  input: string,
  options: { caseInsensitive?: boolean; normalizeKey?(key: string): string } = {},
): boolean {
  const seen = new Set<string>();
  for (const key of keyValueLineKeys(input)) {
    if (!key) {
      continue;
    }
    const normalizedKey = options.normalizeKey ? options.normalizeKey(key) : key;
    const normalized = options.caseInsensitive ? normalizedKey.toLowerCase() : normalizedKey;
    if (seen.has(normalized)) {
      return true;
    }
    seen.add(normalized);
  }
  return false;
}

export function keyValueRecordsEqual(
  left: Record<string, string>,
  right: Record<string, string>,
): boolean {
  const leftEntries = Object.entries(left).sort(([leftKey], [rightKey]) =>
    leftKey.localeCompare(rightKey),
  );
  const rightEntries = Object.entries(right).sort(([leftKey], [rightKey]) =>
    leftKey.localeCompare(rightKey),
  );
  return (
    leftEntries.length === rightEntries.length &&
    leftEntries.every(
      ([key, value], index) =>
        key === rightEntries[index]?.[0] && value === rightEntries[index]?.[1],
    )
  );
}

export function uniqueTrimmedStrings(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function keyValueLineKeys(input: string): string[] {
  return input
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const delimiter = line.indexOf("=");
      return delimiter === -1 ? line : line.slice(0, delimiter).trim();
    });
}
