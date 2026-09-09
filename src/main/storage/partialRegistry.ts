import { chmod, lstat, readFile, rename, rm, writeFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import type { AppPaths } from "../app/paths.js";
import { isMissingFileError } from "./fsErrors.js";
import { repairFileMode } from "./filePermissions.js";

interface PartialRegistryFile {
  schemaVersion: number;
  partPaths: string[];
}

const PARTIAL_REGISTRY_SCHEMA_VERSION = 1;

interface PartialRegistryLoadResult {
  paths: Set<string>;
  supported: boolean;
}

export class PartialFileRegistry {
  private transactionQueue: Promise<void> = Promise.resolve();

  constructor(private readonly paths: AppPaths) {}

  async register(path: string): Promise<void> {
    if (!isPartialPath(path)) {
      return;
    }
    return this.runTransaction(async () => {
      const result = await this.load();
      if (!result.supported) {
        return;
      }
      result.paths.add(path);
      await this.save(result.paths);
    });
  }

  async unregister(path: string): Promise<void> {
    if (!isPartialPath(path)) {
      return;
    }
    return this.runTransaction(async () => {
      const result = await this.load();
      if (!result.supported) {
        return;
      }
      result.paths.delete(path);
      await this.save(result.paths);
    });
  }

  async sweep(): Promise<number> {
    return this.runTransaction(async () => {
      const result = await this.load();
      if (!result.supported) {
        return 0;
      }
      const paths = result.paths;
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
    });
  }

  private runTransaction<T>(transaction: () => Promise<T>): Promise<T> {
    const pending = this.transactionQueue.then(transaction);
    // Keep failures visible to callers while allowing the next transaction to run.
    this.transactionQueue = pending.then(
      () => undefined,
      () => undefined,
    );
    return pending;
  }

  private async load(): Promise<PartialRegistryLoadResult> {
    try {
      const raw = await readFile(this.paths.partialRegistryFile, "utf8");
      const parsed = JSON.parse(raw) as Partial<PartialRegistryFile>;
      await repairFileMode(this.paths.partialRegistryFile);
      if (!isSupportedSchemaVersion(parsed.schemaVersion)) {
        return { paths: new Set(), supported: false };
      }
      if (!Array.isArray(parsed.partPaths)) {
        return { paths: new Set(), supported: true };
      }
      return { paths: new Set(parsed.partPaths.filter(isPartialPath)), supported: true };
    } catch {
      return { paths: new Set(), supported: true };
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

function isSupportedSchemaVersion(value: unknown): boolean {
  return value === undefined || value === 0 || value === PARTIAL_REGISTRY_SCHEMA_VERSION;
}

function isPartialPath(path: unknown): path is string {
  return typeof path === "string" && isAbsolute(path) && path.endsWith(".part");
}
