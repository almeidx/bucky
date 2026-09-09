import { app } from "electron";
import type { Stats } from "node:fs";
import { chmod, mkdir, mkdtemp, readlink, rm } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";
import { lstatIfExists } from "../storage/fsErrors.js";

export interface AppPaths {
  configDir: string;
  stateDir: string;
  logDir: string;
  tempDir: string;
  configFile: string;
  stateFile: string;
  partialRegistryFile: string;
}

// Only paths allocated here may be swept; never accept a caller-supplied location.
const allocatedTempDirectories = new WeakMap<AppPaths, string>();

export async function createAppPaths(): Promise<AppPaths> {
  const configRoot = xdgRootOrFallback("XDG_CONFIG_HOME", "userData");
  const stateRoot = xdgRootOrFallback("XDG_STATE_HOME", "userData");
  const dirName = "bucky";
  const configDir = join(configRoot, dirName);
  const stateDir = join(stateRoot, dirName);
  const logDir = join(stateDir, "logs");
  for (const directory of [configDir, stateDir, logDir]) {
    await ensurePrivateDirectory(directory);
  }
  const tempDir = await createTempDirectory();
  const paths = {
    configDir,
    stateDir,
    logDir,
    tempDir,
    configFile: join(configDir, "config.toml"),
    stateFile: join(stateDir, "state.json"),
    partialRegistryFile: join(stateDir, "partials.json"),
  };
  allocatedTempDirectories.set(paths, tempDir);
  return paths;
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

async function createTempDirectory(): Promise<string> {
  const uid = process.geteuid?.();
  const xdgRuntime = process.env.XDG_RUNTIME_DIR;
  const hasXdgRuntime = Boolean(xdgRuntime && isAbsolute(xdgRuntime));
  const runtimeRoot = resolve(xdgRootOrFallback("XDG_RUNTIME_DIR", "temp"));
  await verifyTempAncestry(runtimeRoot, uid, true);
  if (hasXdgRuntime) {
    assertOwnedTempDirectory(runtimeRoot, await lstatIfExists(runtimeRoot), uid);
  }
  // Never inspect or sweep the legacy shared <temp>/bucky directory.
  const tempRoot = hasXdgRuntime
    ? join(runtimeRoot, "bucky")
    : uid === undefined
      ? await mkdtemp(join(runtimeRoot, "bucky-"))
      : join(runtimeRoot, `bucky-${uid}`);
  await prepareTempDirectory(tempRoot, uid);
  const tempDir = join(tempRoot, "tmp");
  await prepareTempDirectory(tempDir, uid);
  return tempDir;
}

export async function sweepTemp(paths: AppPaths): Promise<void> {
  const tempDir = allocatedTempDirectories.get(paths);
  if (!tempDir || tempDir !== paths.tempDir) {
    throw new Error("Cannot sweep an unverified temporary directory");
  }
  const uid = process.geteuid?.();
  const tempRoot = dirname(tempDir);
  await verifyTempAncestry(tempRoot, uid, false);
  assertOwnedTempDirectory(tempRoot, await lstatIfExists(tempRoot), uid);
  const tempStats = await lstatIfExists(tempDir);
  if (tempStats) {
    assertOwnedTempDirectory(tempDir, tempStats, uid);
  }
  await chmod(tempRoot, 0o700);
  await rm(tempDir, { recursive: true, force: true });
  await prepareTempDirectory(tempDir, uid);
}

async function prepareTempDirectory(directory: string, uid: number | undefined): Promise<void> {
  await verifyTempAncestry(directory, uid, true);
  assertOwnedTempDirectory(directory, await lstatIfExists(directory), uid);
  await chmod(directory, 0o700);
}

function assertOwnedTempDirectory(
  directory: string,
  stats: Stats | undefined,
  uid: number | undefined,
): asserts stats is Stats {
  if (
    !stats?.isDirectory() ||
    (uid !== undefined && (stats.uid !== uid || (stats.mode & 0o022) !== 0))
  ) {
    throw new Error(`Unsafe temporary directory: ${directory}`);
  }
}

async function verifyTempAncestry(
  directory: string,
  uid: number | undefined,
  create: boolean,
  symlinkDepth = 0,
): Promise<Stats> {
  const parent = dirname(directory);
  const parentStats =
    parent === directory ? undefined : await verifyTempAncestry(parent, uid, create, symlinkDepth);
  let stats = await lstatIfExists(directory);
  if (!stats && create) {
    // The parent was checked first. Do not recursively create through unchecked ancestry.
    await mkdir(directory, { mode: 0o700 });
    stats = await lstatIfExists(directory);
  }
  if (
    stats?.isSymbolicLink() &&
    symlinkDepth < 40 &&
    uid !== undefined &&
    stats.uid === 0 &&
    parentStats?.uid === 0 &&
    (parentStats.mode & 0o022) === 0
  ) {
    // Permit stable system aliases such as macOS /var -> /private/var, and
    // check every target component too: realpath would hide untrusted links
    // within the target. Preserve '..' so its preceding component is checked.
    const target = await readlink(directory);
    return verifyTempAncestry(
      isAbsolute(target) ? target : `${parent}${sep}${target}`,
      uid,
      false,
      symlinkDepth + 1,
    );
  }
  if (
    !stats?.isDirectory() ||
    (uid !== undefined &&
      ((stats.uid !== 0 && stats.uid !== uid) ||
        ((stats.mode & 0o022) !== 0 && (stats.mode & 0o1000) === 0)))
  ) {
    throw new Error(`Unsafe temporary directory ancestry: ${directory}`);
  }
  // Sticky shared directories are safe ancestors: other users cannot replace
  // an owned child. Bucky's own directories must additionally pass the stricter check.
  return stats;
}

async function ensurePrivateDirectory(directory: string): Promise<void> {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await chmod(directory, 0o700);
}
