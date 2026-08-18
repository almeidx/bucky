import { webUtils } from "electron";
import type { LocalUploadEntry } from "../shared/types.js";
import {
  droppedDirectoryPath,
  droppedEntryFile,
  droppedEntryForItem,
} from "./droppedFileSystemEntries.js";
import { isPathUnderAnyDirectory } from "./droppedPathInference.js";

export async function droppedFilePaths(
  files: File[],
  items: DataTransferItem[] = [],
): Promise<LocalUploadEntry[]> {
  const filePaths = new Set<string>();
  const discoveredDirectoryPaths: string[] = [];
  const addFile = (file: File | null | undefined, blockedDirectories: Set<string>): void => {
    if (!file) {
      return;
    }
    const path = droppedFilePath(file);
    if (path && !isPathUnderAnyDirectory(path, blockedDirectories)) {
      filePaths.add(path);
    }
  };

  for (const item of items) {
    if (item.kind !== "file") {
      continue;
    }
    const entry = droppedEntryForItem(item);
    if (!entry?.isDirectory) {
      continue;
    }
    const directoryPath = await droppedDirectoryPath({
      entry,
      item,
      pathForFile: droppedFilePath,
    });
    if (directoryPath) {
      discoveredDirectoryPaths.push(directoryPath);
    }
  }
  const directoryPaths = minimalDirectoryPaths(discoveredDirectoryPaths);
  files.forEach((file) => addFile(file, directoryPaths));
  for (const item of items) {
    if (item.kind !== "file") {
      continue;
    }
    const entry = droppedEntryForItem(item);
    if (entry?.isDirectory) {
      continue;
    }
    if (entry?.isFile) {
      addFile(await droppedEntryFile(entry), directoryPaths);
    } else {
      addFile(item.getAsFile(), directoryPaths);
    }
  }
  return [
    ...Array.from(directoryPaths, (path) => ({ path, kind: "directory" as const })),
    ...Array.from(filePaths, (path) => ({ path, kind: "file" as const })),
  ];
}

function minimalDirectoryPaths(paths: string[]): Set<string> {
  const byNormalizedPath = new Map<string, string>();
  for (const path of paths) {
    const normalizedPath = path.replace(/\\/gu, "/").replace(/\/+$/u, "");
    if (!byNormalizedPath.has(normalizedPath)) {
      byNormalizedPath.set(normalizedPath, path);
    }
  }
  const uniquePaths = Array.from(byNormalizedPath.values());
  return new Set(
    uniquePaths.filter(
      (path) =>
        !uniquePaths.some(
          (candidate) => candidate !== path && isPathUnderAnyDirectory(path, new Set([candidate])),
        ),
    ),
  );
}

function droppedFilePath(file: File): string | undefined {
  try {
    const path = webUtils.getPathForFile(file);
    return path ? path : undefined;
  } catch {
    return undefined;
  }
}
