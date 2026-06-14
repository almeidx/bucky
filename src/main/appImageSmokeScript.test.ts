import { execFile } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { describe, expect, it, vi } from "vitest";

const execFileAsync = promisify(execFile);

type SmokeChild = EventEmitter & {
  kill?: ReturnType<typeof vi.fn<(signal?: string) => void>>;
  stderr?: EventEmitter;
  stdout?: EventEmitter;
};

type SmokeTestOptions = {
  access?: (path: string, mode: number) => Promise<void>;
  hasCommand?: (command: string) => boolean;
  log?: (message: string) => void;
  mkdtemp?: (prefix: string) => Promise<string>;
  platform?: NodeJS.Platform;
  readPackageJson?: (path: string) => unknown;
  resolvePackagedPaths?: (root: string, packageMetadata: unknown) => { appImagePath: string };
  rm?: (path: string, options: { force: boolean; recursive: boolean }) => Promise<void>;
  spawn?: (
    command: string,
    args: string[],
    options: { env: Record<string, string>; stdio: string[] },
  ) => SmokeChild;
  waitForExit?: (child: SmokeChild, timeoutMs: number) => Promise<void>;
  waitForReadyMarker?: (path: string, child: SmokeChild, timeoutMs: number) => Promise<string>;
};

type SmokeModule = {
  appImageSmokeCommand(
    appImagePath: string,
    hasXvfbRun: boolean,
    platform?: NodeJS.Platform,
    extraArgs?: string[],
  ): { args: string[]; command: string };
  appImageSmokeEnvironment(
    tempDir: string,
    readyFile: string,
    baseEnv?: Record<string, string | undefined>,
  ): Record<string, string>;
  smokeTestAppImage(root?: string, options?: SmokeTestOptions): Promise<void>;
  waitForReadyMarker(path: string, child: SmokeChild, timeoutMs: number): Promise<string>;
  waitForExit(child: SmokeChild, timeoutMs: number): Promise<void>;
};

describe("AppImage smoke script", () => {
  it("keeps the smoke script syntax valid", async () => {
    await expect(
      execFileAsync("node", ["--check", "scripts/appimage-smoke.mjs"]),
    ).resolves.toBeDefined();
  });

  it("exposes the AppImage launch smoke through package scripts and CI", async () => {
    const packageMetadata = JSON.parse(await readFile("package.json", "utf8"));
    const workflow = await readFile(".github/workflows/ci.yml", "utf8");
    const dependencyIndex = workflow.indexOf("Install Linux test dependencies");
    const fuseInstallIndex = workflow.indexOf(
      "sudo apt-get install -y libfuse2t64 || sudo apt-get install -y libfuse2",
    );
    const packageIndex = workflow.indexOf("pnpm run package:appimage:prepared");
    const verifyIndex = workflow.indexOf("pnpm run verify:appimage");
    const smokeIndex = workflow.indexOf("pnpm run test:appimage");
    const uploadIndex = workflow.indexOf("Upload AppImage artifact");

    expect(packageMetadata.scripts["test:appimage"]).toBe("node scripts/appimage-smoke.mjs");
    expect(dependencyIndex).toBeGreaterThan(-1);
    expect(fuseInstallIndex).toBeGreaterThan(dependencyIndex);
    expect(fuseInstallIndex).toBeLessThan(smokeIndex);
    expect(packageIndex).toBeGreaterThan(-1);
    expect(verifyIndex).toBeGreaterThan(packageIndex);
    expect(smokeIndex).toBeGreaterThan(verifyIndex);
    expect(uploadIndex).toBeGreaterThan(smokeIndex);
  });

  it("uses the test-only renderer readiness marker and Xvfb fallback", async () => {
    const script = await readFile("scripts/appimage-smoke.mjs", "utf8");

    expect(script).toContain("BUCKY_E2E_READY_FILE");
    expect(script).toContain("BUCKY_E2E_QUIT_AFTER_READY");
    expect(script).toContain("xvfb-run");
    expect(script).toContain("--ozone-platform=x11");
    expect(script).toContain("--no-sandbox");
  });

  it("builds an Xvfb-backed Linux AppImage command", async () => {
    const smoke = await loadSmokeScript();

    expect(
      smoke.appImageSmokeCommand("/tmp/Bucky.AppImage", true, "linux", ["--user-data-dir=/tmp/u"]),
    ).toEqual({
      args: [
        "-a",
        "/tmp/Bucky.AppImage",
        "--ozone-platform=x11",
        "--no-sandbox",
        "--user-data-dir=/tmp/u",
      ],
      command: "xvfb-run",
    });
    expect(smoke.appImageSmokeCommand("/tmp/Bucky.AppImage", false, "linux")).toEqual({
      args: ["--ozone-platform=x11", "--no-sandbox"],
      command: "/tmp/Bucky.AppImage",
    });
    expect(smoke.appImageSmokeCommand("/tmp/Bucky.AppImage", true, "darwin")).toEqual({
      args: [],
      command: "/tmp/Bucky.AppImage",
    });
  });

  it("creates an isolated test-only AppImage smoke environment", async () => {
    const smoke = await loadSmokeScript();

    expect(
      smoke.appImageSmokeEnvironment("/tmp/smoke", "/tmp/smoke/ready.json", {
        EMPTY: undefined,
        PATH: "/usr/bin",
      }),
    ).toEqual({
      BUCKY_E2E_MOCK: "1",
      BUCKY_E2E_QUIT_AFTER_READY: "1",
      BUCKY_E2E_READY_FILE: "/tmp/smoke/ready.json",
      ELECTRON_DISABLE_SECURITY_WARNINGS: "true",
      ELECTRON_OZONE_PLATFORM_HINT: "x11",
      GDK_BACKEND: "x11",
      NODE_ENV: "test",
      PATH: "/usr/bin",
      XDG_CONFIG_HOME: "/tmp/smoke/config",
      XDG_RUNTIME_DIR: "/tmp/smoke/runtime",
      XDG_STATE_HOME: "/tmp/smoke/state",
    });
  });

  it("runs the AppImage smoke launch with isolated process helpers", async () => {
    const smoke = await loadSmokeScript();
    const child = new EventEmitter() as SmokeChild;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = vi.fn<(signal?: string) => void>();
    const accessFile = vi.fn<NonNullable<SmokeTestOptions["access"]>>(async () => undefined);
    const log = vi.fn<(message: string) => void>();
    const removeTempDir = vi.fn<NonNullable<SmokeTestOptions["rm"]>>(async () => undefined);
    const spawnProcess = vi.fn<NonNullable<SmokeTestOptions["spawn"]>>(() => child);
    const waitForProcessExit = vi.fn<NonNullable<SmokeTestOptions["waitForExit"]>>(async () => {
      child.emit("exit", 0, null);
    });

    await smoke.smokeTestAppImage("/repo", {
      access: accessFile,
      hasCommand: () => true,
      log,
      mkdtemp: async () => "/tmp/bucky-smoke",
      platform: "linux",
      readPackageJson: () => ({ name: "bucky-electron", version: "0.1.0" }),
      resolvePackagedPaths: () => ({ appImagePath: "/repo/release/Bucky.AppImage" }),
      rm: removeTempDir,
      spawn: spawnProcess,
      waitForExit: waitForProcessExit,
      waitForReadyMarker: async () => JSON.stringify({ title: "Bucky" }),
    });

    expect(accessFile).toHaveBeenCalledWith("/repo/release/Bucky.AppImage", 1);
    expect(spawnProcess).toHaveBeenCalledWith(
      "xvfb-run",
      [
        "-a",
        "/repo/release/Bucky.AppImage",
        "--ozone-platform=x11",
        "--no-sandbox",
        "--user-data-dir=/tmp/bucky-smoke/electron-user-data",
      ],
      expect.objectContaining({
        env: expect.objectContaining({
          BUCKY_E2E_READY_FILE: "/tmp/bucky-smoke/ready.json",
          XDG_CONFIG_HOME: "/tmp/bucky-smoke/config",
        }),
      }),
    );
    expect(waitForProcessExit).toHaveBeenCalledWith(child, 10_000);
    expect(child.kill).not.toHaveBeenCalled();
    expect(removeTempDir).toHaveBeenCalledWith("/tmp/bucky-smoke", {
      force: true,
      recursive: true,
    });
    expect(log).toHaveBeenCalledWith(
      "Verified AppImage launches renderer and exits: /repo/release/Bucky.AppImage",
    );
  });

  it("can read package metadata from disk while using injected launch helpers", async () => {
    const smoke = await loadSmokeScript();
    const root = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-root-"));
    const child = new EventEmitter() as SmokeChild;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = vi.fn<(signal?: string) => void>();
    const resolvePackagedPaths = vi.fn<NonNullable<SmokeTestOptions["resolvePackagedPaths"]>>(
      () => ({ appImagePath: join(root, "release", "Bucky.AppImage") }),
    );
    try {
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({ name: "bucky-electron", version: "0.1.0" }),
      );

      await smoke.smokeTestAppImage(root, {
        access: async () => undefined,
        hasCommand: () => false,
        log: vi.fn<(message: string) => void>(),
        mkdtemp: async () => join(root, "smoke-temp"),
        platform: "linux",
        resolvePackagedPaths,
        rm: async () => undefined,
        spawn: () => child,
        waitForExit: async () => {
          child.emit("exit", 0, null);
        },
        waitForReadyMarker: async () => JSON.stringify({ title: "Bucky" }),
      });
    } finally {
      await rm(root, { force: true, recursive: true });
    }

    expect(resolvePackagedPaths).toHaveBeenCalledWith(root, {
      name: "bucky-electron",
      version: "0.1.0",
    });
  });

  it("does not wait again when the smoke process exits before readiness returns", async () => {
    const smoke = await loadSmokeScript();
    const child = new EventEmitter() as SmokeChild;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = vi.fn<(signal?: string) => void>();
    const waitForProcessExit = vi.fn<NonNullable<SmokeTestOptions["waitForExit"]>>(
      async () => undefined,
    );

    await smoke.smokeTestAppImage("/repo", {
      access: async () => undefined,
      hasCommand: () => false,
      log: vi.fn<(message: string) => void>(),
      mkdtemp: async () => "/tmp/bucky-smoke",
      platform: "linux",
      readPackageJson: () => ({ name: "bucky-electron", version: "0.1.0" }),
      resolvePackagedPaths: () => ({ appImagePath: "/repo/release/Bucky.AppImage" }),
      rm: async () => undefined,
      spawn: () => child,
      waitForExit: waitForProcessExit,
      waitForReadyMarker: async () => {
        child.emit("exit", 0, null);
        return JSON.stringify({ title: "Bucky" });
      },
    });

    expect(waitForProcessExit).not.toHaveBeenCalled();
    expect(child.kill).not.toHaveBeenCalled();
  });

  it("runs a fake executable through the default launch helpers", async () => {
    const smoke = await loadSmokeScript();
    const root = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-defaults-"));
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    try {
      await mkdir(join(root, "release"), { recursive: true });
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({
          build: {
            productName: "Bucky",
          },
          name: "bucky-electron",
          version: "0.1.0",
        }),
      );
      await writeFile(
        join(root, "release", "Bucky-0.1.0.AppImage"),
        [
          "#!/bin/sh",
          'printf "%s\\n" \'{"title":"Bucky"}\' > "$BUCKY_E2E_READY_FILE"',
          "exit 0",
          "",
        ].join("\n"),
        { mode: 0o755 },
      );

      await smoke.smokeTestAppImage(root, {
        hasCommand: () => false,
      });

      expect(log).toHaveBeenCalledWith(
        `Verified AppImage launches renderer and exits: ${join(
          root,
          "release",
          "Bucky-0.1.0.AppImage",
        )}`,
      );
    } finally {
      log.mockRestore();
      await rm(root, { force: true, recursive: true });
    }
  });

  it("terminates the smoke process and cleans up when the renderer marker is invalid", async () => {
    const smoke = await loadSmokeScript();
    const child = new EventEmitter() as SmokeChild;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = vi.fn<(signal?: string) => void>();
    const removeTempDir = vi.fn<NonNullable<SmokeTestOptions["rm"]>>(async () => undefined);
    const waitForProcessExit = vi.fn<NonNullable<SmokeTestOptions["waitForExit"]>>(
      async () => undefined,
    );

    await expect(
      smoke.smokeTestAppImage("/repo", {
        access: async () => undefined,
        hasCommand: () => false,
        log: vi.fn<(message: string) => void>(),
        mkdtemp: async () => "/tmp/bucky-smoke",
        platform: "linux",
        readPackageJson: () => ({ name: "bucky-electron", version: "0.1.0" }),
        resolvePackagedPaths: () => ({ appImagePath: "/repo/release/Bucky.AppImage" }),
        rm: removeTempDir,
        spawn: () => child,
        waitForExit: waitForProcessExit,
        waitForReadyMarker: async () => JSON.stringify({ title: "Unexpected" }),
      }),
    ).rejects.toThrow("AppImage renderer reported unexpected title: Unexpected");

    expect(child.kill).toHaveBeenCalledWith("SIGTERM");
    expect(waitForProcessExit).toHaveBeenCalledWith(child, 2_000);
    expect(removeTempDir).toHaveBeenCalledWith("/tmp/bucky-smoke", {
      force: true,
      recursive: true,
    });
  });

  it("escalates smoke cleanup when the process ignores termination", async () => {
    const smoke = await loadSmokeScript();
    const child = new EventEmitter() as SmokeChild;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = vi.fn<(signal?: string) => void>();

    await expect(
      smoke.smokeTestAppImage("/repo", {
        access: async () => undefined,
        hasCommand: () => false,
        log: vi.fn<(message: string) => void>(),
        mkdtemp: async () => "/tmp/bucky-smoke",
        platform: "linux",
        readPackageJson: () => ({ name: "bucky-electron", version: "0.1.0" }),
        resolvePackagedPaths: () => ({ appImagePath: "/repo/release/Bucky.AppImage" }),
        rm: async () => undefined,
        spawn: () => child,
        waitForExit: async () => {
          throw new Error("still running");
        },
        waitForReadyMarker: async () => JSON.stringify({ title: "Unexpected" }),
      }),
    ).rejects.toThrow("AppImage renderer reported unexpected title: Unexpected");

    expect(child.kill).toHaveBeenCalledTimes(2);
    expect(child.kill).toHaveBeenNthCalledWith(1, "SIGTERM");
    expect(child.kill).toHaveBeenNthCalledWith(2, "SIGKILL");
  });

  it("uses command discovery on non-Linux smoke launches without wrapping the process", async () => {
    const smoke = await loadSmokeScript();
    const child = new EventEmitter() as SmokeChild;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = vi.fn<(signal?: string) => void>();
    const spawnProcess = vi.fn<NonNullable<SmokeTestOptions["spawn"]>>(() => child);

    await smoke.smokeTestAppImage("/repo", {
      access: async () => undefined,
      log: vi.fn<(message: string) => void>(),
      mkdtemp: async () => "/tmp/bucky-smoke",
      platform: "darwin",
      readPackageJson: () => ({ name: "bucky-electron", version: "0.1.0" }),
      resolvePackagedPaths: () => ({ appImagePath: "/repo/release/Bucky.AppImage" }),
      rm: async () => undefined,
      spawn: spawnProcess,
      waitForExit: async () => {
        child.emit("exit", 0, null);
      },
      waitForReadyMarker: async () => JSON.stringify({ title: "Bucky" }),
    });

    expect(spawnProcess).toHaveBeenCalledWith(
      "/repo/release/Bucky.AppImage",
      ["--user-data-dir=/tmp/bucky-smoke/electron-user-data"],
      expect.objectContaining({
        env: expect.objectContaining({
          BUCKY_E2E_READY_FILE: "/tmp/bucky-smoke/ready.json",
        }),
      }),
    );
  });

  it("accepts a readiness marker when the AppImage exits before the polling interval", async () => {
    const smoke = await loadSmokeScript();
    const tempDir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-test-"));
    const readyFile = join(tempDir, "ready.json");
    const child = new EventEmitter() as SmokeChild;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    try {
      const markerPromise = smoke.waitForReadyMarker(readyFile, child, 1_000);
      const marker = `${JSON.stringify({ readyAt: "2026-06-13T00:00:00.000Z", title: "Bucky" })}\n`;

      await writeFile(readyFile, marker);
      child.emit("exit", 0, null);

      await expect(markerPromise).resolves.toBe(marker);
    } finally {
      await rm(tempDir, { force: true, recursive: true });
    }
  });

  it("ignores duplicate AppImage exit notifications after readiness is settled", async () => {
    const smoke = await loadSmokeScript();
    const tempDir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-test-"));
    const readyFile = join(tempDir, "ready.json");
    const child = new StickyExitEmitter() as SmokeChild;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    try {
      const markerPromise = smoke.waitForReadyMarker(readyFile, child, 1_000);
      const marker = `${JSON.stringify({ readyAt: "2026-06-13T00:00:00.000Z", title: "Bucky" })}\n`;

      await writeFile(readyFile, marker);
      child.emit("exit", 0, null);
      expect(() => child.emit("exit", 0, null)).not.toThrow();
      await expect(markerPromise).resolves.toBe(marker);
      expect(() => child.emit("exit", 0, null)).not.toThrow();
      await delay(20);
    } finally {
      await rm(tempDir, { force: true, recursive: true });
    }
  });

  it("ignores late AppImage exit failures after readiness is already settled", async () => {
    const smoke = await loadSmokeScript();
    const tempDir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-test-"));
    const child = new StickyExitEmitter() as SmokeChild;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    try {
      const markerPromise = smoke.waitForReadyMarker(join(tempDir, "ready.json"), child, 1_000);

      child.emit("exit", 1, null);
      expect(() => child.emit("exit", 1, null)).not.toThrow();
      await expect(markerPromise).rejects.toThrow(
        "AppImage exited before renderer readiness (code 1, signal null).",
      );
      expect(() => child.emit("exit", 1, null)).not.toThrow();
      await delay(20);
    } finally {
      await rm(tempDir, { force: true, recursive: true });
    }
  });

  it("ignores readiness timeouts after an exit marker has already settled", async () => {
    const smoke = await loadSmokeScript();
    const tempDir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-test-"));
    const readyFile = join(tempDir, "ready.json");
    const child = new EventEmitter() as SmokeChild;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    const clearTimeoutSpy = vi
      .spyOn(globalThis, "clearTimeout")
      .mockImplementation(() => undefined);
    try {
      const markerPromise = smoke.waitForReadyMarker(readyFile, child, 20);
      const marker = `${JSON.stringify({ readyAt: "2026-06-13T00:00:00.000Z", title: "Bucky" })}\n`;

      await writeFile(readyFile, marker);
      child.emit("exit", 0, null);

      await expect(markerPromise).resolves.toBe(marker);
      await delay(30);
    } finally {
      clearTimeoutSpy.mockRestore();
      await rm(tempDir, { force: true, recursive: true });
    }
  });

  it("ignores polling readiness after an exit marker has already settled", async () => {
    const smoke = await loadSmokeScript();
    const tempDir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-test-"));
    const readyFile = join(tempDir, "ready.json");
    const child = new EventEmitter() as SmokeChild;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    vi.useFakeTimers();
    const clearIntervalSpy = vi
      .spyOn(globalThis, "clearInterval")
      .mockImplementation(() => undefined);
    try {
      const markerPromise = smoke.waitForReadyMarker(readyFile, child, 1_000);
      const marker = `${JSON.stringify({ readyAt: "2026-06-13T00:00:00.000Z", title: "Bucky" })}\n`;

      await writeFile(readyFile, marker);
      child.emit("exit", 0, null);

      await expect(markerPromise).resolves.toBe(marker);
      await vi.advanceTimersByTimeAsync(100);
    } finally {
      vi.clearAllTimers();
      clearIntervalSpy.mockRestore();
      vi.useRealTimers();
      await rm(tempDir, { force: true, recursive: true });
    }
  });

  it("accepts a readiness marker discovered by polling", async () => {
    const smoke = await loadSmokeScript();
    const tempDir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-test-"));
    const readyFile = join(tempDir, "ready.json");
    const child = new EventEmitter() as SmokeChild;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    try {
      const markerPromise = smoke.waitForReadyMarker(readyFile, child, 1_000);
      const marker = `${JSON.stringify({ readyAt: "2026-06-13T00:00:00.000Z", title: "Bucky" })}\n`;

      await writeFile(readyFile, marker);

      await expect(markerPromise).resolves.toBe(marker);
    } finally {
      await rm(tempDir, { force: true, recursive: true });
    }
  });

  it("keeps polling while the readiness marker is still absent", async () => {
    const smoke = await loadSmokeScript();
    const tempDir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-test-"));
    const readyFile = join(tempDir, "ready.json");
    const child = new EventEmitter() as SmokeChild;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    try {
      const markerPromise = smoke.waitForReadyMarker(readyFile, child, 1_000);
      const marker = `${JSON.stringify({ readyAt: "2026-06-13T00:00:00.000Z", title: "Bucky" })}\n`;

      await delay(130);
      await writeFile(readyFile, marker);

      await expect(markerPromise).resolves.toBe(marker);
    } finally {
      await rm(tempDir, { force: true, recursive: true });
    }
  });

  it("reports captured output when readiness times out", async () => {
    const smoke = await loadSmokeScript();
    const tempDir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-test-"));
    const child = new EventEmitter() as SmokeChild;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    try {
      const markerPromise = smoke.waitForReadyMarker(join(tempDir, "ready.json"), child, 20);

      child.stdout.emit("data", "renderer started\n");
      child.stderr.emit("data", "still loading\n");

      await expect(markerPromise).rejects.toThrow(
        "Timed out waiting for AppImage renderer readiness.\nrenderer started\nstill loading\n",
      );
    } finally {
      await rm(tempDir, { force: true, recursive: true });
    }
  });

  it("handles missing child output streams while readiness times out", async () => {
    const smoke = await loadSmokeScript();
    const tempDir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-test-"));
    try {
      await expect(
        smoke.waitForReadyMarker(join(tempDir, "ready.json"), new EventEmitter() as SmokeChild, 20),
      ).rejects.toThrow("Timed out waiting for AppImage renderer readiness.");
    } finally {
      await rm(tempDir, { force: true, recursive: true });
    }
  });

  it("rejects unreadable readiness marker paths", async () => {
    const smoke = await loadSmokeScript();
    const tempDir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-test-"));
    const child = new EventEmitter() as SmokeChild;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    try {
      await expect(smoke.waitForReadyMarker(tempDir, child, 1_000)).rejects.toThrow("EISDIR");
    } finally {
      await rm(tempDir, { force: true, recursive: true });
    }
  });

  it("reports captured output when the AppImage exits without readiness", async () => {
    const smoke = await loadSmokeScript();
    const tempDir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-test-"));
    const child = new EventEmitter() as SmokeChild;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    try {
      const markerPromise = smoke.waitForReadyMarker(join(tempDir, "ready.json"), child, 1_000);

      child.stderr.emit("data", "startup failed");
      child.emit("exit", 1, null);

      await expect(markerPromise).rejects.toThrow(
        "AppImage exited before renderer readiness (code 1, signal null).\nstartup failed",
      );
    } finally {
      await rm(tempDir, { force: true, recursive: true });
    }
  });

  it("waits for AppImage process exit and reports exit timeouts", async () => {
    const smoke = await loadSmokeScript();
    const exitingChild = new EventEmitter() as SmokeChild;
    const exitPromise = smoke.waitForExit(exitingChild, 1_000);

    exitingChild.emit("exit", 0, null);

    await expect(exitPromise).resolves.toBeUndefined();

    const hangingChild = new EventEmitter() as SmokeChild;
    await expect(smoke.waitForExit(hangingChild, 20)).rejects.toThrow(
      "Timed out waiting for AppImage process to exit.",
    );
  });
});

async function loadSmokeScript(): Promise<SmokeModule> {
  return (await import(
    new URL("../../scripts/appimage-smoke.mjs", import.meta.url).href
  )) as SmokeModule;
}

class StickyExitEmitter extends EventEmitter {
  override once(eventName: string | symbol, listener: (...args: unknown[]) => void): this {
    return this.on(eventName, listener);
  }

  override off(_eventName: string | symbol, _listener: (...args: unknown[]) => void): this {
    return this;
  }
}
