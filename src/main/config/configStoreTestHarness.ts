import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach } from "vitest";
import type { AppConfig, CreateConnectionInput } from "../../shared/types.js";
import type { AppPaths } from "../app/paths.js";
import { ConfigStore } from "./configStore.js";

export interface TempConfigDir {
  readonly root: string;
  readonly paths: AppPaths;
}

async function makePaths(): Promise<TempConfigDir> {
  const root = await mkdtemp(join(tmpdir(), "bucky-config-"));
  return {
    root,
    paths: {
      configDir: root,
      stateDir: root,
      logDir: root,
      tempDir: root,
      configFile: join(root, "config.toml"),
      stateFile: join(root, "state.json"),
      partialRegistryFile: join(root, "partials.json"),
    },
  };
}

export function useTempConfigDir(): TempConfigDir {
  const current = { root: "", paths: undefined as unknown as AppPaths };

  beforeEach(async () => {
    const created = await makePaths();
    current.root = created.root;
    current.paths = created.paths;
  });

  afterEach(async () => {
    await chmod(current.root, 0o700).catch(() => undefined);
    await rm(current.root, { recursive: true, force: true });
  });

  return current;
}

export async function loadRestoredConfig(paths: AppPaths, toml: string): Promise<AppConfig> {
  await writeFile(paths.configFile, toml);
  return await new ConfigStore(paths).load();
}

export function createConnectionInput(
  overrides: Partial<CreateConnectionInput> = {},
): CreateConnectionInput {
  return {
    displayName: "Local",
    provider: "minio",
    endpoint: "http://localhost:9000",
    region: "us-east-1",
    addressing: "path",
    skipTlsVerify: false,
    acceptedHttpWarning: true,
    acceptedTlsWarning: false,
    pinnedBuckets: [],
    secret: { accessKeyId: "minioadmin", secretAccessKey: "minioadmin" },
    ...overrides,
  };
}
