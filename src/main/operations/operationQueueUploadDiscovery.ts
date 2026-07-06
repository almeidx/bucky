import { lstat, readdir } from "node:fs/promises";
import { basename, dirname, join, relative, sep } from "node:path";
import type { UploadRequest } from "../../shared/types.js";

export interface UploadPlanItem {
  path: string;
  key: string;
  size: number;
}

export async function discoverUploadItems(
  request: UploadRequest,
  signal: AbortSignal,
): Promise<UploadPlanItem[]> {
  const items: UploadPlanItem[] = [];
  for (const path of request.paths) {
    if (signal.aborted) {
      break;
    }
    for await (const item of uploadItemsForPath(path, request.prefix, signal)) {
      items.push(item);
    }
  }
  return items;
}

async function* uploadItemsForPath(
  rootPath: string,
  prefix: string,
  signal: AbortSignal,
): AsyncGenerator<UploadPlanItem> {
  const entry = await lstat(rootPath);
  if (entry.isFile()) {
    yield {
      path: rootPath,
      key: remoteUploadKey(prefix, basename(rootPath)),
      size: entry.size,
    };
    return;
  }
  if (!entry.isDirectory()) {
    throw new Error("Upload paths must be regular files or directories.");
  }
  yield* walkUploadDirectory(rootPath, dirname(rootPath), prefix, signal);
}

async function* walkUploadDirectory(
  directory: string,
  baseDirectory: string,
  prefix: string,
  signal: AbortSignal,
): AsyncGenerator<UploadPlanItem> {
  if (signal.aborted) {
    return;
  }
  const entries = (await readdir(directory, { withFileTypes: true })).sort((left, right) =>
    left.name.localeCompare(right.name),
  );
  for (const entry of entries) {
    if (signal.aborted) {
      return;
    }
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      yield* walkUploadDirectory(path, baseDirectory, prefix, signal);
      continue;
    }
    if (!entry.isFile()) {
      continue;
    }
    const file = await lstat(path);
    yield {
      path,
      key: remoteUploadKey(prefix, localPathToRemoteRelative(baseDirectory, path)),
      size: file.size,
    };
  }
}

function localPathToRemoteRelative(baseDirectory: string, path: string): string {
  return relative(baseDirectory, path).split(sep).filter(Boolean).join("/");
}

function remoteUploadKey(prefix: string, relativeKey: string): string {
  const cleanRelativeKey = relativeKey.replace(/^\/+/u, "");
  if (!cleanRelativeKey) {
    throw new Error("Upload object key must not be empty.");
  }
  if (!prefix) {
    return cleanRelativeKey;
  }
  return `${prefix.endsWith("/") ? prefix : `${prefix}/`}${cleanRelativeKey}`;
}
