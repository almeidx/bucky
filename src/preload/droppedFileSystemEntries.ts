import { inferDirectoryPathFromDescendant } from "./droppedPathInference.js";

export type DroppedFileSystemEntry = DroppedFileSystemDirectoryEntry | DroppedFileSystemFileEntry;

export interface DroppedFileSystemDirectoryEntry {
  readonly fullPath?: string;
  readonly isDirectory: true;
  readonly isFile: false;
  readonly name: string;
  createReader(): {
    readEntries(
      success: (entries: DroppedFileSystemEntry[]) => void,
      failure?: (error: unknown) => void,
    ): void;
  };
}

export interface DroppedFileSystemFileEntry {
  readonly fullPath?: string;
  readonly isDirectory: false;
  readonly isFile: true;
  readonly name: string;
  file(success: (file: File) => void, failure?: (error: unknown) => void): void;
}

export type DroppedFilePathResolver = (file: File) => string | undefined;

export function droppedEntryForItem(item: DataTransferItem): DroppedFileSystemEntry | undefined {
  const rawEntry = (item as { webkitGetAsEntry?: () => unknown }).webkitGetAsEntry?.();
  return isDroppedEntry(rawEntry) ? rawEntry : undefined;
}

export async function droppedDirectoryPath(input: {
  entry: DroppedFileSystemDirectoryEntry;
  item: DataTransferItem;
  pathForFile: DroppedFilePathResolver;
}): Promise<string | undefined> {
  const { entry, item, pathForFile } = input;
  const directFile = item.getAsFile();
  const directPath = directFile ? pathForFile(directFile) : undefined;
  if (directPath) {
    return directPath;
  }
  const descendant = await firstLocalFileDescendant(entry, pathForFile);
  if (!descendant) {
    return undefined;
  }
  return inferDirectoryPathFromDescendant(entry, descendant.entry, descendant.path);
}

export async function droppedEntryFile(
  entry: DroppedFileSystemFileEntry,
): Promise<File | undefined> {
  return new Promise((resolve) => {
    entry.file(resolve, () => resolve(undefined));
  });
}

async function firstLocalFileDescendant(
  entry: DroppedFileSystemDirectoryEntry,
  pathForFile: DroppedFilePathResolver,
): Promise<{ entry: DroppedFileSystemFileEntry; path: string } | undefined> {
  for (const child of await readDroppedDirectory(entry)) {
    if (child.isFile) {
      const file = await droppedEntryFile(child);
      const path = file ? pathForFile(file) : undefined;
      if (path) {
        return { entry: child, path };
      }
      continue;
    }
    const descendant = await firstLocalFileDescendant(child, pathForFile);
    if (descendant) {
      return descendant;
    }
  }
  return undefined;
}

async function readDroppedDirectory(
  entry: DroppedFileSystemDirectoryEntry,
): Promise<DroppedFileSystemEntry[]> {
  const reader = entry.createReader();
  const entries: DroppedFileSystemEntry[] = [];
  for (;;) {
    const batch = await new Promise<DroppedFileSystemEntry[]>((resolve) => {
      reader.readEntries(resolve, () => resolve([]));
    });
    if (batch.length === 0) {
      return entries;
    }
    entries.push(...batch);
  }
}

function isDroppedEntry(value: unknown): value is DroppedFileSystemEntry {
  return isDroppedDirectoryEntry(value) || isDroppedFileEntry(value);
}

function isDroppedDirectoryEntry(value: unknown): value is DroppedFileSystemDirectoryEntry {
  return (
    isObjectLike(value) &&
    value.isDirectory === true &&
    value.isFile === false &&
    typeof value.name === "string" &&
    typeof value.createReader === "function"
  );
}

function isDroppedFileEntry(value: unknown): value is DroppedFileSystemFileEntry {
  return (
    isObjectLike(value) &&
    value.isDirectory === false &&
    value.isFile === true &&
    typeof value.name === "string" &&
    typeof value.file === "function"
  );
}

// Deliberately looser than shared/guards.ts isRecord: DataTransfer entries arrive as
// array-like objects, so arrays must pass.
function isObjectLike(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
