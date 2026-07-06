import { app } from "electron";
import { chmod, mkdir, rm, stat } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";
import { APP_NAME, APP_VERSION } from "../../shared/constants.js";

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
  const configRoot = xdgRootOrFallback("XDG_CONFIG_HOME", "userData");
  const stateRoot = xdgRootOrFallback("XDG_STATE_HOME", "userData");
  const runtimeRoot = xdgRootOrFallback("XDG_RUNTIME_DIR", "temp");
  const dirName = "bucky";
  const configDir = join(configRoot, dirName);
  const stateDir = join(stateRoot, dirName);
  const logDir = join(stateDir, "logs");
  const tempRoot = join(runtimeRoot, dirName);
  const tempDir = join(tempRoot, "tmp");
  for (const directory of [configDir, stateDir, logDir, tempRoot, tempDir]) {
    await ensurePrivateDirectory(directory);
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

function xdgRootOrFallback(
  envName: string,
  fallbackName: Parameters<typeof app.getPath>[0],
): string {
  const root = process.env[envName];
  if (root && isAbsolute(root)) {
    return root;
  }
  return app.getPath(fallbackName);
}

export async function sweepTemp(paths: AppPaths): Promise<void> {
  await ensurePrivateDirectory(dirname(paths.tempDir));
  await rm(paths.tempDir, { recursive: true, force: true });
  await ensurePrivateDirectory(paths.tempDir);
}

async function ensurePrivateDirectory(directory: string): Promise<void> {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await chmod(directory, 0o700);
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
  return `${APP_NAME}/${APP_VERSION} Electron/${process.versions.electron ?? "unknown"}`;
}
