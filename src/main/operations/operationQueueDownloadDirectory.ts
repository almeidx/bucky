import type { Stats } from "node:fs";
import { lstat, mkdir, realpath } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { isMissingFileError, lstatIfExists } from "../storage/fsErrors.js";

const unsafeDirectory = "Download destination directory is unsafe or has changed.";

/** Resolves an intentional root symlink once, shared by an operation and its retries. */
export class DownloadDirectory {
  private root?: Promise<{ path: string; entry: Stats }>;

  constructor(private readonly selectedPath: string) {}

  resolveRoot(): Promise<{ path: string; entry: Stats }> {
    return (this.root ??= resolveSelectedDirectory(resolve(this.selectedPath)));
  }

  async resolvePath(path: string, preferCanonical = false): Promise<string> {
    const root = await this.resolveRoot();
    const absolute = resolve(path);
    // The selected symlink can itself live beneath the canonical root.
    // Retry destinations may already use the canonical root.
    const fromSelected = relative(resolve(this.selectedPath), absolute);
    const fromCanonical = relative(root.path, absolute);
    const candidates = preferCanonical
      ? [fromCanonical, fromSelected]
      : [fromSelected, fromCanonical];
    const suffix = candidates.find(isDescendant);
    if (suffix === undefined) {
      throw new Error("Download destination must stay inside the selected directory.");
    }
    return join(root.path, suffix);
  }
}

async function resolveSelectedDirectory(
  selectedPath: string,
): Promise<{ path: string; entry: Stats }> {
  const path = await realpath(selectedPath).catch((error: unknown) => {
    if (!isMissingFileError(error)) {
      throw error;
    }
    return undefined;
  });
  if (path) {
    const entry = await lstat(path);
    if (!entry.isDirectory()) {
      throw new Error(unsafeDirectory);
    }
    return { path, entry };
  }
  // A selected directory may not exist yet. Resolve its intentionally selected
  // ancestors, then create one component at a time without following a new link.
  if (await lstatIfExists(selectedPath)) {
    throw new Error(unsafeDirectory);
  }
  const parent = await resolveSelectedDirectory(dirname(selectedPath));
  const currentParent = await lstat(parent.path);
  if (
    !currentParent.isDirectory() ||
    currentParent.dev !== parent.entry.dev ||
    currentParent.ino !== parent.entry.ino
  ) {
    throw new Error(unsafeDirectory);
  }
  const createdPath = join(parent.path, basename(selectedPath));
  await mkdir(createdPath).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
      throw error;
    }
  });
  const entry = await lstat(createdPath);
  if (!entry.isDirectory()) {
    throw new Error(unsafeDirectory);
  }
  return { path: createdPath, entry };
}

/**
 * Detects descendant symlinks and directory replacement at filesystem boundaries.
 * Node's path-based mkdir/rename APIs still have a check-to-use race; this is not
 * a substitute for native directory-relative operations against a hostile local writer.
 */
export class DownloadDirectoryGuard {
  private readonly parents = new Map<string, Stats>();

  constructor(private readonly directory: DownloadDirectory) {}

  resolvePath(path: string, preferCanonical = false): Promise<string> {
    return this.directory.resolvePath(path, preferCanonical);
  }

  async validate(path: string, createParents = false): Promise<void> {
    const root = await this.directory.resolveRoot();
    const suffix = relative(root.path, resolve(path));
    if (!isDescendant(suffix)) {
      throw new Error("Download destination must stay inside the selected directory.");
    }
    this.parents.set(root.path, root.entry);
    await this.checkDirectory(root.path);
    const parent = dirname(suffix);
    if (parent === ".") {
      return;
    }
    let current = root.path;
    for (const segment of parent.split(sep)) {
      current = join(current, segment);
      let entry = await lstatIfExists(current);
      if (!entry && this.parents.has(current)) {
        throw new Error(unsafeDirectory);
      }
      if (!entry && createParents) {
        // Check the accepted ancestors before every mkdir, never recursive mkdir.
        await this.revalidate();
        await mkdir(current).catch((error: unknown) => {
          if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
            throw error;
          }
        });
        entry = await lstat(current);
      }
      if (!entry) {
        return;
      }
      this.acceptDirectory(current, entry);
    }
  }

  async revalidate(): Promise<void> {
    for (const path of this.parents.keys()) {
      await this.checkDirectory(path);
    }
  }

  private async checkDirectory(path: string): Promise<void> {
    const entry = await lstatIfExists(path);
    if (!entry) {
      throw new Error(unsafeDirectory);
    }
    this.acceptDirectory(path, entry);
  }

  private acceptDirectory(path: string, entry: Stats): void {
    const previous = this.parents.get(path);
    if (
      !entry.isDirectory() ||
      (previous && (entry.dev !== previous.dev || entry.ino !== previous.ino))
    ) {
      throw new Error(unsafeDirectory);
    }
    this.parents.set(path, entry);
  }
}

function isDescendant(path: string): boolean {
  return path !== "" && path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}
