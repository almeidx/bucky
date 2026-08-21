export function contentDispositionForFilename(filename?: unknown): string | undefined {
  if (typeof filename !== "string") {
    return undefined;
  }
  const trimmed = filename.trim();
  const normalized = trimmed ? sanitizeContentDispositionFilename(trimmed) : undefined;
  if (!normalized) {
    return undefined;
  }
  const fallback = normalized
    .replace(/[^\x20-\x7e]/gu, "_")
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"');
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeRfc5987Value(normalized)}`;
}

export function formatBytes(bytes?: number): string {
  if (bytes === undefined) {
    return "-";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ["KiB", "MiB", "GiB", "TiB"];
  let value = bytes / 1024;
  let unit = units[0]!;
  for (const next of units.slice(1)) {
    if (value < 1024) {
      break;
    }
    value /= 1024;
    unit = next;
  }
  return `${value.toFixed(value >= 10 ? 1 : 2)} ${unit}`;
}

const COUNT_FORMATTER = new Intl.NumberFormat("en-US");

export function formatCount(count: number): string {
  return COUNT_FORMATTER.format(count);
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) {
    return `${seconds}s`;
  }
  if (seconds < 3600) {
    return `${Math.round(seconds / 60)}m`;
  }
  if (seconds < 86_400) {
    return `${Math.round(seconds / 3600)}h`;
  }
  return `${Math.round(seconds / 86_400)}d`;
}

function encodeRfc5987Value(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/gu,
    (character) => `%${character.codePointAt(0)?.toString(16).toUpperCase().padStart(2, "0")}`,
  );
}

function sanitizeContentDispositionFilename(value: string): string {
  return [...value]
    .map((character) => {
      const codePoint = character.codePointAt(0);
      return character === "/" ||
        character === "\\" ||
        (codePoint !== undefined &&
          (codePoint <= 31 || codePoint === 127 || (codePoint >= 128 && codePoint <= 159)))
        ? "_"
        : character;
    })
    .join("");
}

export function formatByteProgress(progress: { done: number; total?: number }): string {
  return progress.total === undefined
    ? formatBytes(progress.done)
    : formatBytes(progress.done) + " / " + formatBytes(progress.total);
}
