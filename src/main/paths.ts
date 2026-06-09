import { app } from "electron";
import { chmod, mkdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { APP_NAME } from "../shared/constants.js";

export interface AppPaths {
  configDir: string;
  stateDir: string;
  logDir: string;
  tempDir: string;
  configFile: string;
  stateFile: string;
  partialRegistryFile: string;
}

export async function createAppPaths(): Promise<AppPaths> {
  const configRoot = process.env.XDG_CONFIG_HOME ?? app.getPath("userData");
  const stateRoot = process.env.XDG_STATE_HOME ?? app.getPath("userData");
  const runtimeRoot = process.env.XDG_RUNTIME_DIR ?? app.getPath("temp");
  const dirName = "bucky";
  const configDir = join(configRoot, dirName);
  const stateDir = join(stateRoot, dirName);
  const logDir = join(stateDir, "logs");
  const tempDir = join(runtimeRoot, dirName, "tmp");
  for (const directory of [configDir, stateDir, logDir, tempDir]) {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await chmod(directory, 0o700);
  }
  return {
    configDir,
    stateDir,
    logDir,
    tempDir,
    configFile: join(configDir, "config.toml"),
    stateFile: join(stateDir, "state.json"),
    partialRegistryFile: join(stateDir, "partials.json"),
  };
}

export async function sweepTemp(paths: AppPaths): Promise<void> {
  await rm(paths.tempDir, { recursive: true, force: true });
  await mkdir(paths.tempDir, { recursive: true, mode: 0o700 });
  await chmod(paths.tempDir, 0o700);
}

export async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

export function appUserAgent(): string {
  return `${APP_NAME}/0.1 Electron/${process.versions.electron ?? "unknown"}`;
}
