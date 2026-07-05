export interface DroppedDirectoryPathEntry {
  readonly fullPath?: string;
  readonly name: string;
}

export interface DroppedFilePathEntry {
  readonly fullPath?: string;
}

export function inferDirectoryPathFromDescendant(
  directory: DroppedDirectoryPathEntry,
  descendant: DroppedFilePathEntry,
  descendantPath: string,
): string | undefined {
  const relative = entryPathRelativeToDirectory(directory, descendant);
  if (relative) {
    return parentPath(descendantPath, relative.split("/").filter(Boolean).length);
  }
  return pathThroughNamedDirectory(descendantPath, directory.name);
}

export function isPathUnderAnyDirectory(path: string, directories: Set<string>): boolean {
  const normalizedPath = normalizeLocalPath(path);
  for (const directory of directories) {
    const normalizedDirectory = normalizeLocalPath(directory);
    if (
      normalizedPath === normalizedDirectory ||
      normalizedPath.startsWith(`${normalizedDirectory}/`)
    ) {
      return true;
    }
  }
  return false;
}

function entryPathRelativeToDirectory(
  directory: DroppedDirectoryPathEntry,
  descendant: DroppedFilePathEntry,
): string | undefined {
  const directoryPath = normalizeEntryPath(directory.fullPath);
  const descendantPath = normalizeEntryPath(descendant.fullPath);
  if (!directoryPath || !descendantPath) {
    return undefined;
  }
  const prefix = `${directoryPath}/`;
  return descendantPath.startsWith(prefix) ? descendantPath.slice(prefix.length) : undefined;
}

function normalizeEntryPath(path: string | undefined): string | undefined {
  const normalized = path?.replace(/\\/gu, "/").replace(/^\/+|\/+$/gu, "");
  return normalized || undefined;
}

function parentPath(path: string, levels: number): string | undefined {
  let current = path.replace(/[/\\]+$/u, "");
  for (let index = 0; index < levels; index += 1) {
    const separator = Math.max(current.lastIndexOf("/"), current.lastIndexOf("\\"));
    if (separator <= 0) {
      return undefined;
    }
    current = current.slice(0, separator);
  }
  return current || undefined;
}

function pathThroughNamedDirectory(path: string, directoryName: string): string | undefined {
  if (!directoryName) {
    return undefined;
  }
  const normalizedPath = path.replace(/\\/gu, "/");
  const parts = normalizedPath.split("/");
  const directoryIndex = parts.lastIndexOf(directoryName);
  if (directoryIndex === -1) {
    return undefined;
  }
  const prefix = normalizedPath.startsWith("/") ? "/" : "";
  return `${prefix}${parts
    .slice(0, directoryIndex + 1)
    .filter(Boolean)
    .join("/")}`;
}

function normalizeLocalPath(path: string): string {
  return path.replace(/\\/gu, "/").replace(/\/+$/u, "");
}
