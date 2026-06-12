import { chmod, lstat, readFile, rename, rm, writeFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import type { AppPaths } from "./paths.js";

interface PartialRegistryFile {
  schemaVersion: number;
  partPaths: string[];
}

const PARTIAL_REGISTRY_SCHEMA_VERSION = 1;

export class PartialFileRegistry {
  constructor(private readonly paths: AppPaths) {}

  async register(path: string): Promise<void> {
    const paths = await this.load();
    paths.add(path);
    await this.save(paths);
  }

  async unregister(path: string): Promise<void> {
    const paths = await this.load();
    paths.delete(path);
    await this.save(paths);
  }

  async sweep(): Promise<number> {
    const paths = await this.load();
    const remaining = new Set<string>();
    let removed = 0;
    for (const path of paths) {
      try {
        const exists = await lstat(path).then(
          () => true,
          (error) => !isMissingFileError(error),
        );
        if (!exists) {
          continue;
        }
        await rm(path, { force: true });
        removed += 1;
      } catch {
        // Cleanup failures should not block startup, but the next startup can retry them.
        remaining.add(path);
      }
    }
    await this.save(remaining);
    return removed;
  }

  private async load(): Promise<Set<string>> {
    try {
      const raw = await readFile(this.paths.partialRegistryFile, "utf8");
      const parsed = JSON.parse(raw) as Partial<PartialRegistryFile>;
      if (!Array.isArray(parsed.partPaths)) {
        return new Set();
      }
      await repairFileMode(this.paths.partialRegistryFile);
      return new Set(parsed.partPaths.filter(isPartialPath));
    } catch {
      return new Set();
    }
  }

  private async save(paths: Set<string>): Promise<void> {
    const payload: PartialRegistryFile = {
      schemaVersion: PARTIAL_REGISTRY_SCHEMA_VERSION,
      partPaths: [...paths].sort(),
    };
    const tmp = `${this.paths.partialRegistryFile}.tmp`;
    await writeFile(tmp, JSON.stringify(payload, null, 2), { mode: 0o600 });
    await chmod(tmp, 0o600);
    await rename(tmp, this.paths.partialRegistryFile);
  }
}

async function repairFileMode(path: string): Promise<void> {
  try {
    await chmod(path, 0o600);
  } catch {
    return undefined;
  }
}

function isPartialPath(path: unknown): path is string {
  return typeof path === "string" && isAbsolute(path) && path.endsWith(".part");
}

function isMissingFileError(error: unknown): boolean {
  return Boolean(
    error && typeof error === "object" && (error as { code?: unknown }).code === "ENOENT",
  );
}
