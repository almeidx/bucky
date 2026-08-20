import type { Stats } from "node:fs";
import { lstat } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { localRelativePathForKey } from "../../shared/modelLocalPaths.js";
import type { DownloadRequest } from "../../shared/types.js";

export type DownloadTargetResolution =
  | { status: "download"; path: string }
  | { status: "skip"; message: string }
  | { status: "cancel"; message: string };

export async function resolveDownloadTarget(
  destinationRoot: string,
  key: string,
  stripPrefix: string,
  policy: DownloadRequest["conflictPolicy"],
  destinationKind: NonNullable<DownloadRequest["destinationKind"]>,
  preferredPath?: string,
): Promise<DownloadTargetResolution> {
  const parts = localRelativePathForKey(key, stripPrefix);
  const basePath = destinationKind === "file" ? destinationRoot : join(destinationRoot, ...parts);
  if (preferredPath && !(await pathExists(preferredPath))) {
    return { status: "download", path: preferredPath };
  }
  const existing = await lstatIfExists(basePath);
  if (!existing) {
    return { status: "download", path: basePath };
  }
  if (policy === "overwrite") {
    if (!existing.isFile()) {
      throw new Error("Local destination already exists and is not a regular file.");
    }
    return { status: "download", path: basePath };
  }
  if (policy === "ask") {
    throw new Error("Local file already exists and no conflict policy was selected.");
  }
  if (policy === "skip") {
    return { status: "skip", message: "Skipped existing local file." };
  }
  if (policy === "cancel") {
    return { status: "cancel", message: "Canceled because the local file already exists." };
  }
  for (let index = 1; index < 10_000; index += 1) {
    const renamed = localConflictRenamePath(basePath, index);
    if (!(await pathExists(renamed))) {
      return { status: "download", path: renamed };
    }
  }
  throw new Error("Could not find a non-conflicting local file name.");
}

async function pathExists(path: string): Promise<boolean> {
  return lstatIfExists(path).then((entry) => Boolean(entry));
}

async function lstatIfExists(path: string): Promise<Stats | undefined> {
  return lstat(path).catch((error: unknown) => {
    if (isMissingFileError(error)) {
      return undefined;
    }
    throw error;
  });
}

function localConflictRenamePath(basePath: string, index: number): string {
  const directory = dirname(basePath);
  const name = basename(basePath);
  const extension = extname(name);
  const stem = extension ? name.slice(0, -extension.length) : name;
  return join(directory, stem + " (" + index + ")" + extension);
}

function isMissingFileError(error: unknown): boolean {
  return Boolean(
    error && typeof error === "object" && (error as { code?: unknown }).code === "ENOENT",
  );
}
