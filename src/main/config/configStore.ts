import { chmod, readFile, rename, writeFile } from "node:fs/promises";
import { parse, stringify } from "smol-toml";
import { defaultConfig, nowIso } from "../../shared/model.js";
import type {
  AppConfig,
  ConnectionId,
  ConnectionMetadata,
  CreateConnectionInput,
  UpdateConnectionInput,
} from "../../shared/types.js";
import {
  buildCreatedConnection,
  buildUpdatedConnection,
  normalizeBoolean,
  normalizeConfig,
  normalizeConnection,
  normalizeOptionalString,
  normalizePositiveInteger,
} from "./configStoreNormalization.js";
import type { AppPaths } from "../app/paths.js";

export class ConfigStore {
  private config: AppConfig = defaultConfig();

  constructor(private readonly paths: AppPaths) {}

  get snapshot(): AppConfig {
    return structuredClone(this.config);
  }

  async load(): Promise<AppConfig> {
    try {
      const raw = await readFile(this.paths.configFile, "utf8");
      this.config = normalizeConfig(parse(raw) as Partial<AppConfig>);
      await repairFileMode(this.paths.configFile);
    } catch {
      this.config = defaultConfig();
      await this.save();
    }
    return this.snapshot;
  }

  async save(): Promise<void> {
    const tmp = `${this.paths.configFile}.tmp`;
    await writeFile(tmp, stringify(this.config), { mode: 0o600 });
    await chmod(tmp, 0o600);
    await rename(tmp, this.paths.configFile);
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

async function repairFileMode(path: string): Promise<void> {
  try {
    await chmod(path, 0o600);
  } catch {
    return undefined;
  }
}
