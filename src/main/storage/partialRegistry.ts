import { chmod, readFile, rename, writeFile } from "node:fs/promises";
import { isRecord } from "../../shared/guards.js";
import type { AppPaths } from "../app/paths.js";
import { repairFileMode } from "./filePermissions.js";
import {
  isOwnedPartialFile,
  samePartialFileIdentity,
  removeOwnedPartialFile,
  type OwnedPartialFile,
} from "./ownedPartialFile.js";

interface PartialRegistryFile {
  schemaVersion: number;
  partFiles: OwnedPartialFile[];
}

const PARTIAL_REGISTRY_SCHEMA_VERSION = 2;

interface PartialRegistryLoadResult {
  files: Map<string, OwnedPartialFile>;
  supported: boolean;
}

export class PartialFileRegistry {
  private transactionQueue: Promise<void> = Promise.resolve();
  constructor(private readonly paths: AppPaths) {}

  async register(file: OwnedPartialFile): Promise<void> {
    if (!isOwnedPartialFile(file)) return;
    return this.runTransaction(async () => {
      const result = await this.load();
      if (!result.supported) return;
      result.files.set(file.path, file);
      await this.save(result.files);
    });
  }

  async unregister(file: OwnedPartialFile): Promise<void> {
    if (!isOwnedPartialFile(file)) return;
    return this.runTransaction(async () => {
      const result = await this.load();
      if (!result.supported) return;
      const registered = result.files.get(file.path);
      if (registered && samePartialFileIdentity(registered, file)) result.files.delete(file.path);
      await this.save(result.files);
    });
  }

  async sweep(): Promise<number> {
    return this.runTransaction(async () => {
      const result = await this.load();
      if (!result.supported) return 0;
      const remaining = new Map<string, OwnedPartialFile>();
      let removed = 0;
      for (const file of result.files.values()) {
        try {
          if (await removeOwnedPartialFile(file)) removed += 1;
        } catch {
          // Cleanup failures should not block startup, but the next startup can retry them.
          remaining.set(file.path, file);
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
      const parsed: unknown = JSON.parse(raw);
      await repairFileMode(this.paths.partialRegistryFile);
      if (!isRecord(parsed)) {
        return { files: new Map(), supported: true };
      }
      if (!isSupportedSchemaVersion(parsed.schemaVersion)) {
        return { files: new Map(), supported: false };
      }
      // Legacy path-only entries cannot prove ownership. Preserve their files when migrating.
      if (
        parsed.schemaVersion !== PARTIAL_REGISTRY_SCHEMA_VERSION ||
        !Array.isArray(parsed.partFiles)
      ) {
        return { files: new Map(), supported: true };
      }
      return {
        files: new Map(
          parsed.partFiles.filter(isOwnedPartialFile).map((file) => [file.path, file]),
        ),
        supported: true,
      };
    } catch {
      return { files: new Map(), supported: true };
    }
  }

  private async save(files: Map<string, OwnedPartialFile>): Promise<void> {
    const payload: PartialRegistryFile = {
      schemaVersion: PARTIAL_REGISTRY_SCHEMA_VERSION,
      partFiles: [...files.keys()].sort().map((path) => files.get(path)!),
    };
    const tmp = `${this.paths.partialRegistryFile}.tmp`;
    await writeFile(tmp, JSON.stringify(payload, null, 2), { mode: 0o600 });
    await chmod(tmp, 0o600);
    await rename(tmp, this.paths.partialRegistryFile);
  }
}

function isSupportedSchemaVersion(value: unknown): boolean {
  return (
    value === undefined || value === 0 || value === 1 || value === PARTIAL_REGISTRY_SCHEMA_VERSION
  );
}
