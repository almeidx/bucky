import { randomUUID } from "node:crypto";
import { chmod, readFile, rename, writeFile } from "node:fs/promises";
import { parse, stringify } from "smol-toml";
import { CONFIG_SCHEMA_VERSION } from "../../shared/constants.js";
import { defaultConfig, nowIso } from "../../shared/modelDefaults.js";
import type {
  AppConfig,
  ConnectionId,
  ConnectionMetadata,
  CreateConnectionInput,
  UpdateConnectionInput,
  ValidationResult,
} from "../../shared/types.js";
import type { AppPaths } from "../app/paths.js";
import { warnBestEffort, type WarningLogger } from "../logging/logger.js";
import { buildCreatedConnection, buildUpdatedConnection } from "./configStoreConnectionBuilders.js";
import {
  normalizeConnection,
  normalizeRestoredConnections,
} from "./configStoreConnectionNormalization.js";
import {
  normalizeBoolean,
  normalizeOptionalString,
  normalizePositiveInteger,
} from "./configStoreNormalizationPrimitives.js";
export { buildCreatedConnection, buildUpdatedConnection } from "./configStoreConnectionBuilders.js";
export { normalizeConnection } from "./configStoreConnectionNormalization.js";
export {
  normalizeBoolean,
  normalizeOptionalString,
  normalizePositiveInteger,
} from "./configStoreNormalizationPrimitives.js";
import { repairFileMode } from "../storage/filePermissions.js";
import { normalizeValidationResult } from "./configStoreValidationNormalization.js";

const noopWarningLogger: WarningLogger = { warn: () => undefined };

export class ConfigStore {
  // Connection records are replaced on every mutation; their identity is the in-memory revision.
  private config: AppConfig = defaultConfig();
  private saveQueue: Promise<void> = Promise.resolve();
  private corruptBackupPending = false;

  constructor(
    private readonly paths: AppPaths,
    private readonly logger?: WarningLogger,
  ) {}

  get snapshot(): AppConfig {
    return structuredClone(this.config);
  }

  async load(): Promise<AppConfig> {
    try {
      const raw = await readFile(this.paths.configFile, "utf8");
      this.config = normalizeConfig(parse(raw) as Partial<AppConfig>);
      await repairFileMode(this.paths.configFile);
    } catch (error) {
      this.config = defaultConfig();
      if (isFileMissing(error)) {
        await this.save();
      } else {
        await this.preserveUnreadableConfig(error);
      }
    }
    return this.snapshot;
  }

  async save(): Promise<void> {
    const payload = stringify(this.config);
    const pending = this.saveQueue.then(() => this.writeConfig(payload));
    this.saveQueue = pending.catch(() => undefined);
    await pending;
  }

  private async writeConfig(payload: string): Promise<void> {
    if (this.corruptBackupPending) {
      const retried = await this.moveCorruptConfigAside(
        new Error("Retrying deferred corrupt-config backup before overwrite"),
      );
      if (retried) {
        this.corruptBackupPending = false;
      }
    }
    const tmp = `${this.paths.configFile}.tmp`;
    await writeFile(tmp, payload, { mode: 0o600 });
    await chmod(tmp, 0o600);
    await rename(tmp, this.paths.configFile);
  }

  private async preserveUnreadableConfig(error: unknown): Promise<void> {
    if (!(await this.moveCorruptConfigAside(error))) {
      this.corruptBackupPending = true;
    }
  }

  private async moveCorruptConfigAside(error: unknown): Promise<boolean> {
    const backupPath = `${this.paths.configFile}.corrupt-${Date.now()}-${randomUUID()}`;
    const logger = this.logger ?? noopWarningLogger;
    try {
      await rename(this.paths.configFile, backupPath);
      warnBestEffort(logger, "Config file was unreadable and has been preserved for recovery", {
        error,
        backupPath,
      });
      return true;
    } catch (renameError) {
      warnBestEffort(logger, "Config file was unreadable and could not be preserved", {
        error,
        renameError,
      });
      return false;
    }
  }

  async upsertConnection(
    input: CreateConnectionInput | UpdateConnectionInput,
  ): Promise<ConnectionMetadata> {
    const update = "id" in input;
    const at = nowIso();
    let next: ConnectionMetadata;
    if (update) {
      const existing = this.config.connections.find((connection) => connection.id === input.id);
      if (!existing) {
        throw new Error("Connection not found.");
      }
      next = buildUpdatedConnection(existing, input as UpdateConnectionInput, at);
    } else {
      next = buildCreatedConnection(input as CreateConnectionInput, at);
    }
    const index = this.config.connections.findIndex((connection) => connection.id === next.id);
    if (index >= 0) {
      this.config.connections[index] = next;
    } else {
      this.config.connections.push(next);
    }
    await this.save();
    return structuredClone(next);
  }

  async patchConnection(connection: ConnectionMetadata): Promise<void> {
    const normalized = normalizeConnection(connection);
    const index = this.config.connections.findIndex((item) => item.id === normalized.id);
    if (index === -1) {
      this.config.connections.push(normalized);
    } else {
      this.config.connections[index] = normalized;
    }
    await this.save();
  }

  async removeConnection(id: ConnectionId): Promise<void> {
    this.config.connections = this.config.connections.filter((connection) => connection.id !== id);
    await this.save();
  }

  /**
   * Apply feedback only to the exact record captured before the asynchronous operation.
   * Pass the record from findConnection, not a cloned snapshot or an upsert return value.
   * Check and replace synchronously so edits, credential updates, and removal cannot race the save.
   */
  async patchConnectionValidation(
    expected: ConnectionMetadata,
    result: ValidationResult,
  ): Promise<void> {
    const index = this.config.connections.findIndex((connection) => connection.id === expected.id);
    if (index === -1) {
      return;
    }
    const current = this.config.connections[index];
    if (current !== expected) {
      return;
    }
    this.config.connections[index] = {
      ...current,
      status: result.ok ? "verified" : "error",
      lastValidation: normalizeValidationResult(result),
      updatedAt: nowIso(),
    };
    await this.save();
  }

  /** Returns the store-owned revision. Callers must not mutate it. */
  findConnection(id: ConnectionId): ConnectionMetadata | undefined {
    return this.config.connections.find((connection) => connection.id === id);
  }

  async setDefaultDownloadDirectory(directory: unknown, alwaysAsk: unknown): Promise<void> {
    this.config.defaultDownloadDirectory = normalizeOptionalString(directory);
    this.config.alwaysAskDownloadDirectory = normalizeBoolean(alwaysAsk);
    await this.save();
  }

  async setRowSoftCeiling(ceiling: unknown): Promise<void> {
    this.config.rowSoftCeiling = normalizePositiveInteger(ceiling, this.config.rowSoftCeiling);
    await this.save();
  }

  async setVerboseLogging(verbose: unknown): Promise<boolean> {
    const normalized = normalizeBoolean(verbose);
    this.config.verboseLogging = normalized;
    await this.save();
    return normalized;
  }
}

function isFileMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === "ENOENT";
}

export function normalizeConfig(input: Partial<AppConfig>): AppConfig {
  const base = defaultConfig();
  if (!isSupportedSchemaVersion(input.schemaVersion)) {
    return base;
  }
  return {
    schemaVersion: CONFIG_SCHEMA_VERSION,
    rowSoftCeiling: normalizePositiveInteger(input.rowSoftCeiling, base.rowSoftCeiling),
    defaultDownloadDirectory: normalizeOptionalString(input.defaultDownloadDirectory),
    alwaysAskDownloadDirectory: normalizeBoolean(input.alwaysAskDownloadDirectory),
    verboseLogging: normalizeBoolean(input.verboseLogging),
    connections: Array.isArray(input.connections)
      ? normalizeRestoredConnections(input.connections as unknown[])
      : [],
  };
}

function isSupportedSchemaVersion(value: unknown): boolean {
  return value === undefined || value === 0 || value === 1 || value === CONFIG_SCHEMA_VERSION;
}
