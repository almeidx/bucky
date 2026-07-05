import { makeObjectRow } from "../../../../shared/model.js";
import type { ObjectRow } from "../../../../shared/types.js";

export function optimisticUploadRows(paths: string[], prefix: string): ObjectRow[] {
  const rowPrefix = normalizedRemoteUploadPrefix(prefix);
  const byKey = new Map<string, ObjectRow>();
  for (const path of paths) {
    const key = remoteUploadKeyForLocalPath(prefix, path);
    if (!key) {
      continue;
    }
    byKey.set(key, makeObjectRow({ key, prefix: rowPrefix, type: "object" }));
  }
  return [...byKey.values()];
}

export function remoteUploadKeyForLocalPath(prefix: string, path: string): string | undefined {
  const basename = localUploadPathBasename(path);
  if (!basename) {
    return undefined;
  }
  return `${normalizedRemoteUploadPrefix(prefix)}${basename}`;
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
