#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import { constants } from "node:fs";
import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolvePackagedPaths } from "./verify-appimage.mjs";

const defaultReadyTimeoutMs = 60_000;
const exitTimeoutMs = 10_000;

export function waitForReadyMarker(path, child, timeoutMs) {
  let output = "";
  child.stdout?.on("data", (chunk) => {
    output += String(chunk);
  });
  child.stderr?.on("data", (chunk) => {
    output += String(chunk);
  });

  return new Promise((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      settled = true;
      clearInterval(interval);
      clearTimeout(timeout);
      child.off("exit", onExit);
    };
    const readMarker = () =>
      readFile(path, "utf8")
        .then((content) => {
          if (!settled) {
            cleanup();
            resolve(content);
          }
        })
        .catch((error) => {
          if (error?.code !== "ENOENT" && !settled) {
            cleanup();
            reject(error);
          }
        });
    const onExit = (code, signal) => {
      if (settled) {
        return;
      }
      void readFile(path, "utf8")
        .then((content) => {
          if (!settled) {
            cleanup();
            resolve(content);
          }
        })
        .catch(() => {
          if (!settled) {
            cleanup();
            reject(
              new Error(
                `AppImage exited before renderer readiness (code ${String(code)}, signal ${String(
                  signal,
                )}).\n${output}`,
              ),
            );
          }
        });
    };
    const interval = setInterval(() => void readMarker(), 100);
    const timeout = setTimeout(() => {
      if (!settled) {
        cleanup();
        reject(new Error(`Timed out waiting for AppImage renderer readiness.\n${output}`));
      }
    }, timeoutMs);
    child.once("exit", onExit);
  });
}

export function waitForExit(child, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      child.off("exit", onExit);
      reject(new Error("Timed out waiting for AppImage process to exit."));
    }, timeoutMs);
    const onExit = () => {
      clearTimeout(timeout);
      resolve();
    };
    child.once("exit", onExit);
  });
}

export function appImageSmokeCommand(
  appImagePath,
  hasXvfbRun,
  platform = process.platform,
  extraArgs = [],
) {
  const appArgs =
    platform === "linux" ? ["--ozone-platform=x11", "--no-sandbox", ...extraArgs] : extraArgs;
  if (platform === "linux" && hasXvfbRun) {
    return { args: ["-a", appImagePath, ...appArgs], command: "xvfb-run" };
  }
  return { args: appArgs, command: appImagePath };
}

export function appImageSmokeEnvironment(tempDir, readyFile, baseEnv = process.env) {
  const env = Object.fromEntries(
    Object.entries(baseEnv).filter((entry) => typeof entry[1] === "string"),
  );
  return {
    ...env,
    BUCKY_E2E_MOCK: "1",
    BUCKY_E2E_QUIT_AFTER_READY: "1",
    BUCKY_E2E_READY_FILE: readyFile,
    ELECTRON_DISABLE_SECURITY_WARNINGS: "true",
    ELECTRON_OZONE_PLATFORM_HINT: "x11",
    GDK_BACKEND: "x11",
    NODE_ENV: "test",
    XDG_CONFIG_HOME: join(tempDir, "config"),
    XDG_RUNTIME_DIR: join(tempDir, "runtime"),
    XDG_STATE_HOME: join(tempDir, "state"),
  };
}

export async function smokeTestAppImage(root = process.cwd(), options = {}) {
  const readPackageJson =
    options.readPackageJson ?? ((path) => JSON.parse(readFileSync(path, "utf8")));
  const resolvePackagePaths = options.resolvePackagedPaths ?? resolvePackagedPaths;
  const accessFile = options.access ?? access;
  const makeTempDir = options.mkdtemp ?? mkdtemp;
  const removeTempDir = options.rm ?? rm;
  const spawnProcess = options.spawn ?? spawn;
  const commandExists = options.hasCommand ?? hasCommand;
  const waitForRendererReady = options.waitForReadyMarker ?? waitForReadyMarker;
  const waitForProcessExit = options.waitForExit ?? waitForExit;
  const log = options.log ?? console.log;
  const platform = options.platform ?? process.platform;

  const packageMetadata = readPackageJson(resolve(root, "package.json"));
  const { appImagePath } = resolvePackagePaths(root, packageMetadata);
  await accessFile(appImagePath, constants.X_OK);

  const tempDir = await makeTempDir(join(tmpdir(), "bucky-appimage-smoke-"));
  const readyFile = join(tempDir, "ready.json");
  let child;
  let exited = false;
  try {
    const { command, args } = appImageSmokeCommand(
      appImagePath,
      commandExists("xvfb-run"),
      platform,
      [`--user-data-dir=${join(tempDir, "electron-user-data")}`],
    );
    child = spawnProcess(command, args, {
      env: appImageSmokeEnvironment(tempDir, readyFile),
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.once("exit", () => {
      exited = true;
    });

    const marker = JSON.parse(
      await waitForRendererReady(
        readyFile,
        child,
        appImageSmokeTimeout("BUCKY_APPIMAGE_READY_TIMEOUT_MS", defaultReadyTimeoutMs),
      ),
    );
    if (marker.title !== "Bucky") {
      throw new Error(`AppImage renderer reported unexpected title: ${String(marker.title)}`);
    }
    if (!exited) {
      await waitForProcessExit(child, exitTimeoutMs);
    }
    log(`Verified AppImage launches renderer and exits: ${appImagePath}`);
  } finally {
    if (child && !exited) {
      child.kill("SIGTERM");
      await waitForProcessExit(child, 2_000).catch(() => {
        child?.kill("SIGKILL");
      });
    }
    await removeTempDir(tempDir, { force: true, recursive: true });
  }
}

function hasCommand(command) {
  return spawnSync("sh", ["-c", `command -v ${shellQuote(command)} >/dev/null 2>&1`]).status === 0;
}

export function appImageSmokeTimeout(name, fallback, env = process.env) {
  const raw = env[name];
  if (raw === undefined || raw === "") {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer.`);
  }
  return value;
}

function shellQuote(value) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

/* v8 ignore start */
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await smokeTestAppImage();
}
/* v8 ignore stop */
