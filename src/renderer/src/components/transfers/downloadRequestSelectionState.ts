import type { ObjectRow } from "../../../../shared/types.js";

export interface DownloadSelection {
  keys: string[];
  prefixes: string[];
}

export function downloadSelectionFromRows(
  rows: readonly ObjectRow[],
): DownloadSelection | undefined {
  const keys = rows.filter((row) => row.type !== "prefix").map((row) => row.key);
  const prefixes = rows.filter((row) => row.type === "prefix").map((row) => row.key);
  return keys.length === 0 && prefixes.length === 0 ? undefined : { keys, prefixes };
}
