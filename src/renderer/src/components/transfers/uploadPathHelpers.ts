import { makeObjectRow } from "../../../../shared/modelObjectRows.js";
import type { LocalUploadEntry, ObjectRow } from "../../../../shared/types.js";

export interface UploadDestinationCollision {
  destinationKey: string;
  entries: LocalUploadEntry[];
}

export function optimisticUploadRows(entries: LocalUploadEntry[], prefix: string): ObjectRow[] {
  const rowPrefix = normalizedRemoteUploadPrefix(prefix);
  const byKey = new Map<string, ObjectRow>();
  for (const entry of entries) {
    const key = remoteUploadKeyForLocalPath(prefix, entry);
    if (!key) {
      continue;
    }
    byKey.set(
      key,
      makeObjectRow({
        key,
        prefix: rowPrefix,
        type: entry.kind === "directory" ? "prefix" : "object",
      }),
    );
  }
  return [...byKey.values()];
}

export function remoteUploadKeyForLocalPath(
  prefix: string,
  entry: LocalUploadEntry,
): string | undefined {
  const basename = localUploadPathBasename(entry.path);
  if (!basename) {
    return undefined;
  }
  const key = `${normalizedRemoteUploadPrefix(prefix)}${basename}`;
  return entry.kind === "directory" ? `${key}/` : key;
}

export function uploadDestinationCollisions(
  entries: LocalUploadEntry[],
  prefix: string,
): UploadDestinationCollision[] {
  const entriesByDestination = new Map<string, LocalUploadEntry[]>();
  for (const entry of entries) {
    const destinationKey = remoteUploadKeyForLocalPath(prefix, entry);
    if (!destinationKey) {
      continue;
    }
    const collidingEntries = entriesByDestination.get(destinationKey) ?? [];
    collidingEntries.push(entry);
    entriesByDestination.set(destinationKey, collidingEntries);
  }
  return [...entriesByDestination.entries()].flatMap(([destinationKey, collidingEntries]) =>
    collidingEntries.length > 1 ? [{ destinationKey, entries: collidingEntries }] : [],
  );
}

export function normalizedRemoteUploadPrefix(prefix: string): string {
  if (!prefix) {
    return "";
  }
  return prefix.endsWith("/") ? prefix : `${prefix}/`;
}

export function localUploadPathBasename(path: string): string | undefined {
  const normalized = path.replace(/[\\/]+$/u, "");
  if (!normalized) {
    return undefined;
  }
  return normalized.split(/[\\/]/u).pop() || undefined;
}
