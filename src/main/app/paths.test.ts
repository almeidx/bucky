import { chmod, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { APP_NAME, APP_VERSION } from "../../shared/constants.js";

const electronMock = vi.hoisted(() => ({
  app: {
    getPath: vi.fn<(name: string) => string>((name) => `/unused/${name}`),
  },
}));

vi.mock("electron", () => electronMock);

import { appUserAgent, createAppPaths, pathExists, sweepTemp } from "./paths.js";

describe("app paths", () => {
  const previousConfigHome = process.env.XDG_CONFIG_HOME;
  const previousStateHome = process.env.XDG_STATE_HOME;
  const previousRuntimeDir = process.env.XDG_RUNTIME_DIR;

  afterEach(() => {
    restoreEnv("XDG_CONFIG_HOME", previousConfigHome);
    restoreEnv("XDG_STATE_HOME", previousStateHome);
    restoreEnv("XDG_RUNTIME_DIR", previousRuntimeDir);
    electronMock.app.getPath.mockClear();
  });

  it("creates XDG app directories with restrictive permissions and sweeps temp data", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-paths-"));
    try {
      process.env.XDG_CONFIG_HOME = join(root, "config");
      process.env.XDG_STATE_HOME = join(root, "state");
      process.env.XDG_RUNTIME_DIR = join(root, "runtime");
      const tempRoot = join(root, "runtime", "bucky");
      for (const directory of [
        join(root, "config", "bucky"),
        join(root, "state", "bucky"),
        join(root, "state", "bucky", "logs"),
        tempRoot,
        join(tempRoot, "tmp"),
      ]) {
        await mkdir(directory, { recursive: true });
        await chmod(directory, 0o755);
      }

      const paths = await createAppPaths();

      expect(paths.configDir).toBe(join(root, "config", "bucky"));
      expect(paths.stateDir).toBe(join(root, "state", "bucky"));
      expect(paths.logDir).toBe(join(root, "state", "bucky", "logs"));
      expect(paths.tempDir).toBe(join(tempRoot, "tmp"));
      for (const directory of [
        paths.configDir,
        paths.stateDir,
        paths.logDir,
        tempRoot,
        paths.tempDir,
      ]) {
        expect((await stat(directory)).mode & 0o777).toBe(0o700);
      }
      expect(electronMock.app.getPath).not.toHaveBeenCalled();

      const stalePreview = join(paths.tempDir, "stale-preview.txt");
      await writeFile(stalePreview, "stale");
      await chmod(tempRoot, 0o755);

      await sweepTemp(paths);

      await expect(readFile(stalePreview, "utf8")).rejects.toThrow("ENOENT");
      expect((await stat(tempRoot)).mode & 0o777).toBe(0o700);
      expect((await stat(paths.tempDir)).mode & 0o777).toBe(0o700);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("uses Electron path fallbacks when XDG roots are absent", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-path-fallbacks-"));
    try {
      delete process.env.XDG_CONFIG_HOME;
      delete process.env.XDG_STATE_HOME;
      delete process.env.XDG_RUNTIME_DIR;
      electronMock.app.getPath.mockImplementation((name) => join(root, "electron", name));

      const paths = await createAppPaths();

      expect(paths.configDir).toBe(join(root, "electron", "userData", "bucky"));
      expect(paths.stateDir).toBe(join(root, "electron", "userData", "bucky"));
      expect(paths.tempDir).toBe(join(root, "electron", "temp", "bucky", "tmp"));
      expect(electronMock.app.getPath.mock.calls.map(([name]) => name)).toEqual([
        "userData",
        "userData",
        "temp",
      ]);
      for (const directory of [paths.configDir, paths.stateDir, paths.logDir, paths.tempDir]) {
        expect((await stat(directory)).mode & 0o777).toBe(0o700);
      }
    } finally {
      electronMock.app.getPath.mockImplementation((name) => `/unused/${name}`);
      await rm(root, { recursive: true, force: true });
    }
  });

  it("ignores blank or relative XDG roots", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-path-invalid-xdg-"));
    try {
      process.env.XDG_CONFIG_HOME = "relative-config";
      process.env.XDG_STATE_HOME = "";
      process.env.XDG_RUNTIME_DIR = "relative-runtime";
      electronMock.app.getPath.mockImplementation((name) => join(root, "electron", name));

      const paths = await createAppPaths();

      expect(paths.configDir).toBe(join(root, "electron", "userData", "bucky"));
      expect(paths.stateDir).toBe(join(root, "electron", "userData", "bucky"));
      expect(paths.tempDir).toBe(join(root, "electron", "temp", "bucky", "tmp"));
      expect(electronMock.app.getPath.mock.calls.map(([name]) => name)).toEqual([
        "userData",
        "userData",
        "temp",
      ]);
      for (const directory of [paths.configDir, paths.stateDir, paths.logDir, paths.tempDir]) {
        expect((await stat(directory)).mode & 0o777).toBe(0o700);
      }
    } finally {
      electronMock.app.getPath.mockImplementation((name) => `/unused/${name}`);
      await rm(root, { recursive: true, force: true });
    }
  });

  it("checks path existence and formats the app user agent", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-path-exists-"));
    try {
      expect(await pathExists(root)).toBe(true);
      expect(await pathExists(join(root, "missing"))).toBe(false);
      expect(appUserAgent()).toBe(
        `${APP_NAME}/${APP_VERSION} Electron/${process.versions.electron ?? "unknown"}`,
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

function restoreEnv(name: string, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[name];
    return;
  }
  process.env[name] = value;
}
