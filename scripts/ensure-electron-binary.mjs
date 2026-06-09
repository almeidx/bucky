import { downloadArtifact } from "@electron/get";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import process from "node:process";
import { promisify } from "node:util";

const require = createRequire(import.meta.url);
const execFileAsync = promisify(execFile);
const electronPackagePath = require.resolve("electron/package.json");
const electronDir = dirname(electronPackagePath);
const electronPackage = require(electronPackagePath);
const platformPath = getPlatformPath();
const pathFile = join(electronDir, "path.txt");
const distPath = process.env.ELECTRON_OVERRIDE_DIST_PATH ?? join(electronDir, "dist");

if (await isInstalled()) {
  process.exit(0);
}

await rm(distPath, { recursive: true, force: true });
await mkdir(distPath, { recursive: true });

const zipPath = await downloadArtifact({
  version: electronPackage.version,
  artifactName: "electron",
  force: process.env.force_no_cache === "true",
  cacheRoot: process.env.electron_config_cache,
  checksums:
    process.env.electron_use_remote_checksums ||
    process.env.npm_config_electron_use_remote_checksums
      ? undefined
      : require("electron/checksums.json"),
  platform:
    process.env.ELECTRON_INSTALL_PLATFORM ?? process.env.npm_config_platform ?? process.platform,
  arch: process.env.ELECTRON_INSTALL_ARCH ?? process.env.npm_config_arch ?? process.arch,
});

await execFileAsync("unzip", ["-q", zipPath, "-d", distPath]);

const extractedTypesPath = join(distPath, "electron.d.ts");
if (existsSync(extractedTypesPath)) {
  await rename(extractedTypesPath, join(electronDir, "electron.d.ts"));
}
await writeFile(pathFile, platformPath);

async function isInstalled() {
  try {
    const version = (await readFile(join(distPath, "version"), "utf8")).replace(/^v/, "");
    const currentPath = await readFile(pathFile, "utf8");
    return (
      version === electronPackage.version &&
      currentPath === platformPath &&
      existsSync(join(distPath, platformPath))
    );
  } catch {
    return false;
  }
}

function getPlatformPath() {
  const platform =
    process.env.ELECTRON_INSTALL_PLATFORM ?? process.env.npm_config_platform ?? process.platform;

  switch (platform) {
    case "mas":
    case "darwin":
      return "Electron.app/Contents/MacOS/Electron";
    case "freebsd":
    case "openbsd":
    case "linux":
      return "electron";
    case "win32":
      return "electron.exe";
    default:
      throw new Error(`Electron builds are not available on platform: ${platform}`);
  }
}
