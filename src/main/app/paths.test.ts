import * as fsPromises from "node:fs/promises";
import {
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const electronMock = vi.hoisted(() => ({
  app: {
    getPath: vi.fn<(name: string) => string>((name) => `/unused/${name}`),
  },
}));

vi.mock("electron", () => electronMock);
vi.mock("node:fs/promises", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:fs/promises")>()),
}));

import { createAppPaths, sweepTemp } from "./paths.js";

describe("app paths", () => {
  const previousConfigHome = process.env.XDG_CONFIG_HOME;
  const previousStateHome = process.env.XDG_STATE_HOME;
  const previousRuntimeDir = process.env.XDG_RUNTIME_DIR;

  afterEach(() => {
    restoreEnv("XDG_CONFIG_HOME", previousConfigHome);
    restoreEnv("XDG_STATE_HOME", previousStateHome);
    restoreEnv("XDG_RUNTIME_DIR", previousRuntimeDir);
    vi.restoreAllMocks();
    electronMock.app.getPath.mockReset();
    electronMock.app.getPath.mockImplementation((name) => `/unused/${name}`);
  });

  it("creates XDG app directories with restrictive permissions and sweeps temp data", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "bucky-paths-")));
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
      await chmod(join(root, "runtime"), 0o755);

      const paths = await createAppPaths();

      expect(paths.configDir).toBe(join(root, "config", "bucky"));
      expect(paths.stateDir).toBe(join(root, "state", "bucky"));
      expect(paths.logDir).toBe(join(root, "state", "bucky", "logs"));
      expect(paths.tempDir).toBe(join(tempRoot, "tmp"));
      expect((await stat(join(root, "runtime"))).mode & 0o777).toBe(0o755);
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
      expect((await stat(join(root, "runtime"))).mode & 0o777).toBe(0o755);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it.each([
    { name: "absent", configHome: undefined, stateHome: undefined, runtimeDir: undefined },
    { name: "blank", configHome: "", stateHome: "  ", runtimeDir: "" },
    {
      name: "relative",
      configHome: "relative-config",
      stateHome: "relative-state",
      runtimeDir: "relative-runtime",
    },
  ])("uses Electron path fallbacks when XDG roots are $name", async (fixture) => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "bucky-path-fallbacks-")));
    try {
      restoreEnv("XDG_CONFIG_HOME", fixture.configHome);
      restoreEnv("XDG_STATE_HOME", fixture.stateHome);
      restoreEnv("XDG_RUNTIME_DIR", fixture.runtimeDir);
      electronMock.app.getPath.mockImplementation((name) => join(root, "electron", name));

      const paths = await createAppPaths();

      expect(paths.configDir).toBe(join(root, "electron", "userData", "bucky"));
      expect(paths.stateDir).toBe(join(root, "electron", "userData", "bucky"));
      expect(dirname(dirname(paths.tempDir))).toBe(join(root, "electron", "temp"));
      expect(basename(paths.tempDir)).toBe("tmp");
      const expectedName = process.geteuid
        ? new RegExp(`^bucky-${process.geteuid()}$`)
        : /^bucky-.+/;
      expect(basename(dirname(paths.tempDir))).toMatch(expectedName);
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

  it("leaves the legacy shared temporary directory untouched during migration", async () => {
    await withPathFixture(async (root) => {
      delete process.env.XDG_RUNTIME_DIR;
      const legacyRoot = join(root, "electron", "temp", "bucky");
      const legacyTemp = join(legacyRoot, "tmp");
      await mkdir(legacyTemp, { recursive: true, mode: 0o755 });
      await chmod(legacyRoot, 0o755);
      await chmod(legacyTemp, 0o755);
      const marker = join(legacyTemp, "keep.txt");
      await writeFile(marker, "legacy data");

      const paths = await createAppPaths();
      await sweepTemp(paths);

      expect(paths.tempDir).not.toBe(legacyTemp);
      expect(await readFile(marker, "utf8")).toBe("legacy data");
      expect((await stat(legacyRoot)).mode & 0o777).toBe(0o755);
      expect((await stat(legacyTemp)).mode & 0o777).toBe(0o755);
    });
  });

  it.runIf(Boolean(process.geteuid))(
    "creates a private fallback root under a shared sticky temporary directory",
    async () => {
      await withPathFixture(async (root) => {
        delete process.env.XDG_RUNTIME_DIR;
        const temporaryBase = join(root, "electron", "temp");
        await mkdir(temporaryBase, { recursive: true, mode: 0o700 });
        await chmod(temporaryBase, 0o1777);

        const paths = await createAppPaths();
        await sweepTemp(paths);

        expect(dirname(dirname(paths.tempDir))).toBe(temporaryBase);
        expect((await stat(temporaryBase)).mode & 0o7777).toBe(0o1777);
        expect((await stat(dirname(paths.tempDir))).mode & 0o777).toBe(0o700);
        expect((await stat(paths.tempDir)).mode & 0o777).toBe(0o700);
      });
    },
  );

  it.runIf(Boolean(process.geteuid))(
    "allocates separate private fallback roots when a Unix user ID is unavailable",
    async () => {
      await withPathFixture(async (root) => {
        delete process.env.XDG_RUNTIME_DIR;
        vi.spyOn(process, "geteuid").mockReturnValue(undefined!);

        const first = await createAppPaths();
        const second = await createAppPaths();
        const marker = join(second.tempDir, "keep.txt");
        await writeFile(marker, "other allocation");
        await sweepTemp(first);

        expect(first.tempDir).not.toBe(second.tempDir);
        for (const paths of [first, second]) {
          expect(dirname(dirname(paths.tempDir))).toBe(join(root, "electron", "temp"));
          expect(basename(dirname(paths.tempDir))).toMatch(/^bucky-.+/);
          expect((await stat(dirname(paths.tempDir))).mode & 0o777).toBe(0o700);
        }
        expect(await readFile(marker, "utf8")).toBe("other allocation");
      });
    },
  );

  it.runIf(process.platform === "darwin")(
    "accepts the macOS system temporary path through its trusted /var alias",
    async ({ skip }) => {
      const root = await mkdtemp(join(tmpdir(), "bucky-system-alias-"));
      try {
        if ((await realpath(root)) === root) {
          skip("The system temporary path does not contain a symlink on this host");
        }
        process.env.XDG_CONFIG_HOME = join(root, "config");
        process.env.XDG_STATE_HOME = join(root, "state");
        delete process.env.XDG_RUNTIME_DIR;
        electronMock.app.getPath.mockImplementation((name) => join(root, "electron", name));
        expect(await realpath(root)).not.toBe(root);

        const paths = await createAppPaths();
        await sweepTemp(paths);

        expect((await stat(paths.tempDir)).isDirectory()).toBe(true);
        expect((await stat(paths.tempDir)).mode & 0o777).toBe(0o700);
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    },
  );

  it.runIf(Boolean(process.geteuid))(
    "reuses the current user's existing fallback root and removes stale temporary data",
    async () => {
      await withPathFixture(async (root) => {
        delete process.env.XDG_RUNTIME_DIR;
        const tempRoot = join(root, "electron", "temp", `bucky-${process.geteuid!()}`);
        const tempDir = join(tempRoot, "tmp");
        await mkdir(tempDir, { recursive: true, mode: 0o755 });
        await chmod(tempRoot, 0o755);
        await chmod(tempDir, 0o755);
        const marker = join(tempDir, "stale.txt");
        await writeFile(marker, "stale");

        const paths = await createAppPaths();
        expect(paths.tempDir).toBe(tempDir);
        await sweepTemp(paths);

        await expect(readFile(marker, "utf8")).rejects.toThrow("ENOENT");
        expect((await stat(tempRoot)).mode & 0o777).toBe(0o700);
        expect((await stat(tempDir)).mode & 0o777).toBe(0o700);
      });
    },
  );

  it.runIf(Boolean(process.geteuid)).each(["runtime", "bucky", "tmp"])(
    "rejects a foreign-owned %s directory without changing its mode or contents",
    async (level) => {
      await withPathFixture(async (root) => {
        const runtimeRoot = join(root, "runtime");
        const tempRoot = join(runtimeRoot, "bucky");
        const tempDir = join(tempRoot, "tmp");
        await mkdir(tempDir, { recursive: true, mode: 0o755 });
        const foreignDir = { runtime: runtimeRoot, bucky: tempRoot, tmp: tempDir }[level]!;
        await chmod(foreignDir, 0o755);
        const marker = join(tempDir, "keep.txt");
        await writeFile(marker, "untouched");
        mockForeignOwner(foreignDir);

        await expect(createAppPaths()).rejects.toThrow(/[Uu]n(?:safe|verified)/);

        expect((await stat(foreignDir)).mode & 0o777).toBe(0o755);
        expect(await readFile(marker, "utf8")).toBe("untouched");
      });
    },
  );

  it.runIf(Boolean(process.geteuid))(
    "rejects a foreign-owned fallback root without changing it",
    async () => {
      await withPathFixture(async (root) => {
        delete process.env.XDG_RUNTIME_DIR;
        const tempRoot = join(root, "electron", "temp", `bucky-${process.geteuid!()}`);
        await mkdir(tempRoot, { recursive: true, mode: 0o755 });
        await chmod(tempRoot, 0o755);
        const marker = join(tempRoot, "keep.txt");
        await writeFile(marker, "untouched");
        mockForeignOwner(tempRoot);

        await expect(createAppPaths()).rejects.toThrow(/[Uu]n(?:safe|verified)/);

        expect((await stat(tempRoot)).mode & 0o777).toBe(0o755);
        expect(await readFile(marker, "utf8")).toBe("untouched");
      });
    },
  );

  it.each(["runtime", "bucky", "tmp"])(
    "rejects a symlink at %s without modifying its target",
    async (level) => {
      await withPathFixture(async (root) => {
        const runtimeRoot = join(root, "runtime");
        const tempRoot = join(runtimeRoot, "bucky");
        const tempDir = join(tempRoot, "tmp");
        const link = { runtime: runtimeRoot, bucky: tempRoot, tmp: tempDir }[level]!;
        await mkdir(dirname(link), { recursive: true, mode: 0o700 });
        const target = join(root, "target");
        await mkdir(target, { mode: 0o755 });
        await chmod(target, 0o755);
        const marker = join(target, "keep.txt");
        await writeFile(marker, "untouched");
        await symlink(target, link, "dir");

        await expect(createAppPaths()).rejects.toThrow(/[Uu]n(?:safe|verified)/);

        expect((await lstat(link)).isSymbolicLink()).toBe(true);
        expect((await stat(target)).mode & 0o777).toBe(0o755);
        expect(await readFile(marker, "utf8")).toBe("untouched");
      });
    },
  );

  it("rejects a symlink in the fallback base's ancestry without modifying its target", async () => {
    await withPathFixture(async (root) => {
      delete process.env.XDG_RUNTIME_DIR;
      const target = join(root, "target");
      await mkdir(target, { mode: 0o755 });
      await chmod(target, 0o755);
      await symlink(target, join(root, "electron"), "dir");

      await expect(createAppPaths()).rejects.toThrow(/[Uu]n(?:safe|verified)/);

      await expect(stat(join(target, "temp"))).rejects.toThrow("ENOENT");
      expect((await stat(target)).mode & 0o777).toBe(0o755);
    });
  });

  it.runIf(Boolean(process.geteuid))(
    "rejects an untrusted writable runtime ancestor without repairing its permissions",
    async () => {
      await withPathFixture(async (root) => {
        const unsafeParent = join(root, "unsafe");
        await mkdir(unsafeParent, { mode: 0o777 });
        await chmod(unsafeParent, 0o777);
        process.env.XDG_RUNTIME_DIR = join(unsafeParent, "runtime");

        await expect(createAppPaths()).rejects.toThrow(/[Uu]n(?:safe|verified)/);

        expect((await stat(unsafeParent)).mode & 0o777).toBe(0o777);
        await expect(stat(join(unsafeParent, "runtime"))).rejects.toThrow("ENOENT");
      });
    },
  );

  it.runIf(Boolean(process.geteuid)).each(["direct", "parent traversal"])(
    "rejects an untrusted link within a system alias target (%s)",
    async (kind) => {
      await withPathFixture(async (root) => {
        delete process.env.XDG_RUNTIME_DIR;
        const systemDirectory = join(root, "system");
        const alias = join(systemDirectory, "alias");
        const target = join(root, "target");
        const untrustedLink = join(root, "untrusted-link");
        await mkdir(systemDirectory, { mode: 0o755 });
        await mkdir(target, { mode: 0o755 });
        await symlink(target, untrustedLink, "dir");
        await symlink(
          kind === "direct" ? untrustedLink : `${untrustedLink}/../target`,
          alias,
          "dir",
        );
        const originalLstat = fsPromises.lstat;
        vi.spyOn(fsPromises, "lstat").mockImplementation(async (path, options) => {
          const entry = await originalLstat(path, options);
          if (String(path) === systemDirectory || String(path) === alias) {
            entry.uid = 0;
          } else if (String(path) === untrustedLink) {
            entry.uid = process.geteuid!() + 1;
          }
          return entry;
        });
        electronMock.app.getPath.mockImplementation((name) =>
          name === "temp" ? join(alias, "temp") : join(root, "electron", name),
        );

        await expect(createAppPaths()).rejects.toThrow(/[Uu]n(?:safe|verified)/);

        await expect(stat(join(target, "temp"))).rejects.toThrow("ENOENT");
      });
    },
  );

  it("rejects a replaced temporary parent before sweeping or changing permissions", async () => {
    await withPathFixture(async (root) => {
      const paths = await createAppPaths();
      const tempRoot = dirname(paths.tempDir);
      await rename(tempRoot, `${tempRoot}-original`);
      const target = join(root, "target");
      await mkdir(join(target, "tmp"), { recursive: true, mode: 0o755 });
      await chmod(target, 0o755);
      const marker = join(target, "tmp", "keep.txt");
      await writeFile(marker, "untouched");
      await symlink(target, tempRoot, "dir");

      await expect(sweepTemp(paths)).rejects.toThrow(/[Uu]n(?:safe|verified)/);

      expect((await stat(target)).mode & 0o777).toBe(0o755);
      expect(await readFile(marker, "utf8")).toBe("untouched");
    });
  });

  it.runIf(Boolean(process.geteuid))(
    "rejects a temporary directory whose ownership changed before sweeping",
    async () => {
      await withPathFixture(async () => {
        const paths = await createAppPaths();
        const marker = join(paths.tempDir, "keep.txt");
        await writeFile(marker, "untouched");
        mockForeignOwner(paths.tempDir);

        await expect(sweepTemp(paths)).rejects.toThrow(/[Uu]n(?:safe|verified)/);

        expect(await readFile(marker, "utf8")).toBe("untouched");
      });
    },
  );

  it.each(["mutated", "unrecognized"])(
    "rejects %s application paths without sweeping another directory",
    async (kind) => {
      await withPathFixture(async (root) => {
        const paths = await createAppPaths();
        const target = join(root, "target", "tmp");
        await mkdir(target, { recursive: true, mode: 0o700 });
        const marker = join(target, "keep.txt");
        await writeFile(marker, "untouched");
        const sweepPaths = kind === "mutated" ? paths : { ...paths };
        sweepPaths.tempDir = target;

        await expect(sweepTemp(sweepPaths)).rejects.toThrow(/[Uu]n(?:safe|verified)/);

        expect(await readFile(marker, "utf8")).toBe("untouched");
      });
    },
  );

  it("recreates a missing temporary directory within its verified parent", async () => {
    await withPathFixture(async () => {
      const paths = await createAppPaths();
      await rm(paths.tempDir, { recursive: true });

      await sweepTemp(paths);

      expect((await stat(paths.tempDir)).isDirectory()).toBe(true);
      expect((await stat(paths.tempDir)).mode & 0o777).toBe(0o700);
    });
  });

  it("does not recreate a missing temporary parent during sweep", async () => {
    await withPathFixture(async () => {
      const paths = await createAppPaths();
      const tempRoot = dirname(paths.tempDir);
      await rm(tempRoot, { recursive: true });

      await expect(sweepTemp(paths)).rejects.toThrow(/[Uu]n(?:safe|verified)/);

      await expect(stat(tempRoot)).rejects.toThrow("ENOENT");
    });
  });

  it("removes a nested symlink without sweeping its target", async () => {
    await withPathFixture(async (root) => {
      const paths = await createAppPaths();
      const target = join(root, "target");
      await mkdir(target, { mode: 0o700 });
      const marker = join(target, "keep.txt");
      await writeFile(marker, "untouched");
      const link = join(paths.tempDir, "nested-link");
      await symlink(target, link, "dir");

      await sweepTemp(paths);

      await expect(lstat(link)).rejects.toThrow("ENOENT");
      expect(await readFile(marker, "utf8")).toBe("untouched");
    });
  });
});

async function withPathFixture(run: (root: string) => Promise<void>): Promise<void> {
  const root = await realpath(await mkdtemp(join(tmpdir(), "bucky-path-regression-")));
  try {
    process.env.XDG_CONFIG_HOME = join(root, "config");
    process.env.XDG_STATE_HOME = join(root, "state");
    process.env.XDG_RUNTIME_DIR = join(root, "runtime");
    electronMock.app.getPath.mockImplementation((name) => join(root, "electron", name));
    await run(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

function mockForeignOwner(directory: string): void {
  const originalLstat = fsPromises.lstat;
  vi.spyOn(fsPromises, "lstat").mockImplementation(async (path, options) => {
    const entry = await originalLstat(path, options);
    if (String(path) === directory) {
      entry.uid = process.geteuid!() + 1;
    }
    return entry;
  });
}

function restoreEnv(name: string, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[name];
    return;
  }
  process.env[name] = value;
}
