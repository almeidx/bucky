import { webUtils } from "electron";
import {
  droppedDirectoryPath,
  droppedEntryFile,
  droppedEntryForItem,
} from "./droppedFileSystemEntries.js";
import { isPathUnderAnyDirectory } from "./droppedPathInference.js";

export async function droppedFilePaths(
  files: File[],
  items: DataTransferItem[] = [],
): Promise<string[]> {
  const paths = new Set<string>();
  const directoryPaths = new Set<string>();
  const addFile = (file: File | null | undefined, blockedDirectories = directoryPaths): void => {
    if (!file) {
      return;
    }
    const path = droppedFilePath(file);
    if (path && !isPathUnderAnyDirectory(path, blockedDirectories)) {
      paths.add(path);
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
      directoryPaths.add(directoryPath);
      paths.add(directoryPath);
    }
  }
  files.forEach((file) => addFile(file));
  for (const item of items) {
    if (item.kind !== "file") {
      continue;
    }
    const entry = droppedEntryForItem(item);
    if (entry?.isDirectory) {
      continue;
    }
    if (entry?.isFile) {
      addFile(await droppedEntryFile(entry));
    } else {
      addFile(item.getAsFile());
    }
  }
  return Array.from(paths);
}

function droppedFilePath(file: File): string | undefined {
  try {
    const path = webUtils.getPathForFile(file);
    return path ? path : undefined;
  } catch {
    return undefined;
  }
}
