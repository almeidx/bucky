import { EventEmitter } from "node:events";
import fsPromises, { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  createSmokeChild,
  defaultSmokeOptions,
  loadSmokeScript,
  type SmokeChild,
  type SmokeTestOptions,
  StickyExitEmitter,
} from "./appImageSmokeScriptTestHarness.js";

const readyMarker = `${JSON.stringify({ readyAt: "2026-06-13T00:00:00.000Z", title: "Bucky" })}\n`;

async function withTempDir<T>(run: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-test-"));
  try {
    return await run(dir);
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
}

function createStickyChild(): SmokeChild {
  const child = new StickyExitEmitter() as SmokeChild;
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  return child;
}

describe("AppImage smoke command construction", () => {
  it("parses the AppImage readiness timeout override", async () => {
    const smoke = await loadSmokeScript();

    expect(smoke.appImageSmokeTimeout("BUCKY_APPIMAGE_READY_TIMEOUT_MS", 60_000, {})).toBe(60_000);
    expect(
      smoke.appImageSmokeTimeout("BUCKY_APPIMAGE_READY_TIMEOUT_MS", 60_000, {
        BUCKY_APPIMAGE_READY_TIMEOUT_MS: "90000",
      }),
    ).toBe(90_000);
    expect(() =>
      smoke.appImageSmokeTimeout("BUCKY_APPIMAGE_READY_TIMEOUT_MS", 60_000, {
        BUCKY_APPIMAGE_READY_TIMEOUT_MS: "0",
      }),
    ).toThrow("BUCKY_APPIMAGE_READY_TIMEOUT_MS must be a positive integer.");
  });

  it.each([
    {
      expected: {
        args: [
          "-a",
          "/tmp/Bucky.AppImage",
          "--ozone-platform=x11",
          "--no-sandbox",
          "--user-data-dir=/tmp/u",
        ],
        command: "xvfb-run",
      },
      extraArgs: ["--user-data-dir=/tmp/u"],
      hasXvfbRun: true,
      platform: "linux" as NodeJS.Platform,
      scenario: "wraps Linux launches in xvfb-run when it is available",
    },
    {
      expected: {
        args: ["--ozone-platform=x11", "--no-sandbox"],
        command: "/tmp/Bucky.AppImage",
      },
      hasXvfbRun: false,
      platform: "linux" as NodeJS.Platform,
      scenario: "runs the AppImage directly on Linux without xvfb-run",
    },
    {
      expected: { args: [], command: "/tmp/Bucky.AppImage" },
      hasXvfbRun: true,
      platform: "darwin" as NodeJS.Platform,
      scenario: "drops Linux-only flags on other platforms",
    },
  ])("$scenario", async ({ expected, extraArgs, hasXvfbRun, platform }) => {
    const smoke = await loadSmokeScript();

    expect(
      smoke.appImageSmokeCommand("/tmp/Bucky.AppImage", hasXvfbRun, platform, extraArgs),
    ).toEqual(expected);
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
});

describe("AppImage smoke launch", () => {
  it("runs the AppImage smoke launch with isolated process helpers", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();
    const accessFile = vi.fn<NonNullable<SmokeTestOptions["access"]>>(async () => undefined);
    const log = vi.fn<(message: string) => void>();
    const removeTempDir = vi.fn<NonNullable<SmokeTestOptions["rm"]>>(async () => undefined);
    const spawnProcess = vi.fn<NonNullable<SmokeTestOptions["spawn"]>>(() => child);
    const waitForProcessExit = vi.fn<NonNullable<SmokeTestOptions["waitForExit"]>>(async () => {
      child.emit("exit", 0, null);
    });

    await smoke.smokeTestAppImage(
      "/repo",
      defaultSmokeOptions(child, {
        access: accessFile,
        hasCommand: () => true,
        log,
        rm: removeTempDir,
        spawn: spawnProcess,
        waitForExit: waitForProcessExit,
      }),
    );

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
    const child = createSmokeChild();
    const resolvePackagedPaths = vi.fn<NonNullable<SmokeTestOptions["resolvePackagedPaths"]>>(
      () => ({ appImagePath: join(root, "release", "Bucky.AppImage") }),
    );
    try {
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({ name: "bucky", version: "0.1.0" }),
      );

      await smoke.smokeTestAppImage(
        root,
        defaultSmokeOptions(child, {
          mkdtemp: async () => join(root, "smoke-temp"),
          readPackageJson: undefined,
          resolvePackagedPaths,
          waitForExit: async () => {
            child.emit("exit", 0, null);
          },
        }),
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }

    expect(resolvePackagedPaths).toHaveBeenCalledWith(root, {
      name: "bucky",
      version: "0.1.0",
    });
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
          name: "bucky",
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
});

describe("AppImage smoke lifecycle", () => {
  it.each([
    { code: 1, signal: null },
    { code: null, signal: "SIGSEGV" },
  ])(
    "rejects an early exit with code $code and signal $signal despite readiness",
    async ({ code, signal }) => {
      const smoke = await loadSmokeScript();
      const child = createSmokeChild();
      const log = vi.fn<(message: string) => void>();

      await expect(
        smoke.smokeTestAppImage(
          "/repo",
          defaultSmokeOptions(child, {
            log,
            waitForReadyMarker: async () => {
              child.emit("exit", code, signal);
              return readyMarker;
            },
          }),
        ),
      ).rejects.toThrow(
        `AppImage exited unsuccessfully (code ${String(code)}, signal ${String(signal)}).`,
      );

      expect(log).not.toHaveBeenCalled();
      expect(child.kill).not.toHaveBeenCalled();
    },
  );

  it.each([
    { code: 1, signal: null },
    { code: null, signal: "SIGSEGV" },
  ])(
    "rejects exit with code $code and signal $signal after readiness polling",
    async ({ code, signal }) => {
      const smoke = await loadSmokeScript();
      const child = createSmokeChild();
      const log = vi.fn<(message: string) => void>();

      await withTempDir(async (tempDir) => {
        const readyFile = join(tempDir, "ready.json");
        await writeFile(readyFile, readyMarker);
        await expect(
          smoke.smokeTestAppImage(
            "/repo",
            defaultSmokeOptions(child, {
              log,
              waitForExit: undefined,
              waitForReadyMarker: async () => {
                const marker = await smoke.waitForReadyMarker(readyFile, child, 1_000);
                setImmediate(() => child.emit("exit", code, signal));
                return marker;
              },
            }),
          ),
        ).rejects.toThrow(
          `AppImage exited unsuccessfully (code ${String(code)}, signal ${String(signal)}).`,
        );
      });

      expect(log).not.toHaveBeenCalled();
      expect(child.kill).not.toHaveBeenCalled();
    },
  );

  it("does not wait again when the smoke process exits before readiness returns", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();
    const waitForProcessExit = vi.fn<NonNullable<SmokeTestOptions["waitForExit"]>>(
      async () => undefined,
    );

    await smoke.smokeTestAppImage(
      "/repo",
      defaultSmokeOptions(child, {
        waitForExit: waitForProcessExit,
        waitForReadyMarker: async () => {
          child.emit("exit", 0, null);
          return JSON.stringify({ title: "Bucky" });
        },
      }),
    );

    expect(waitForProcessExit).not.toHaveBeenCalled();
    expect(child.kill).not.toHaveBeenCalled();
  });

  it.each(["exit", "error"])(
    "retains a spawn-time %s before readiness starts waiting",
    async (event) => {
      const smoke = await loadSmokeScript();
      const child = createSmokeChild();
      const log = vi.fn<(message: string) => void>();

      await withTempDir(async (tempDir) => {
        await expect(
          smoke.smokeTestAppImage(
            "/repo",
            defaultSmokeOptions(child, {
              log,
              spawn: () => {
                queueMicrotask(() => {
                  if (event === "error") {
                    child.emit("error", new Error("spawn ENOENT"));
                  } else {
                    child.emit("exit", 1, null);
                  }
                });
                return child;
              },
              waitForReadyMarker: async () => {
                await Promise.resolve();
                return smoke.waitForReadyMarker(join(tempDir, "ready.json"), child, 20);
              },
            }),
          ),
        ).rejects.toThrow(
          event === "error"
            ? "spawn ENOENT"
            : "AppImage exited unsuccessfully (code 1, signal null).",
        );
      });

      expect(log).not.toHaveBeenCalled();
      expect(child.kill).not.toHaveBeenCalled();
    },
  );

  it("preserves abnormal exit when removing the temporary directory fails", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();
    const removeTempDir = vi.fn<NonNullable<SmokeTestOptions["rm"]>>(async () => {
      throw new Error("cleanup failed");
    });

    await expect(
      smoke.smokeTestAppImage(
        "/repo",
        defaultSmokeOptions(child, {
          rm: removeTempDir,
          waitForReadyMarker: async () => {
            child.emit("exit", null, "SIGSEGV");
            return readyMarker;
          },
        }),
      ),
    ).rejects.toThrow("AppImage exited unsuccessfully (code null, signal SIGSEGV).");
    expect(removeTempDir).toHaveBeenCalledOnce();
  });

  it("reports cleanup failure after an otherwise successful smoke test", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();
    await expect(
      smoke.smokeTestAppImage(
        "/repo",
        defaultSmokeOptions(child, {
          rm: async () => {
            throw new Error("cleanup failed");
          },
        }),
      ),
    ).rejects.toThrow("cleanup failed");
  });

  it("preserves the exit timeout when process termination and directory cleanup fail", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();
    child.kill?.mockImplementation(() => {
      throw new Error("kill failed");
    });
    const removeTempDir = vi.fn<NonNullable<SmokeTestOptions["rm"]>>(async () => {
      throw new Error("cleanup failed");
    });
    await expect(
      smoke.smokeTestAppImage(
        "/repo",
        defaultSmokeOptions(child, {
          rm: removeTempDir,
          waitForExit: () => smoke.waitForExit(child, 20),
        }),
      ),
    ).rejects.toThrow("Timed out waiting for AppImage process to exit.");
    expect(removeTempDir).toHaveBeenCalledOnce();
  });

  it("keeps the readiness timeout when cleanup exits on SIGTERM before waiting", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();
    child.kill?.mockImplementation((signal) => {
      child.emit("exit", null, signal);
    });

    await withTempDir(async (tempDir) => {
      await expect(
        smoke.smokeTestAppImage(
          "/repo",
          defaultSmokeOptions(child, {
            waitForExit: undefined,
            waitForReadyMarker: () =>
              smoke.waitForReadyMarker(join(tempDir, "ready.json"), child, 20),
          }),
        ),
      ).rejects.toThrow("Timed out waiting for AppImage renderer readiness.");
    });
    expect(child.kill).toHaveBeenCalledExactlyOnceWith("SIGTERM");
  });

  it("terminates the smoke process and cleans up when the renderer marker is invalid", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();
    const removeTempDir = vi.fn<NonNullable<SmokeTestOptions["rm"]>>(async () => undefined);
    const waitForProcessExit = vi.fn<NonNullable<SmokeTestOptions["waitForExit"]>>(
      async () => undefined,
    );

    await expect(
      smoke.smokeTestAppImage(
        "/repo",
        defaultSmokeOptions(child, {
          rm: removeTempDir,
          waitForExit: waitForProcessExit,
          waitForReadyMarker: async () => JSON.stringify({ title: "Unexpected" }),
        }),
      ),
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
    const child = createSmokeChild();

    await expect(
      smoke.smokeTestAppImage(
        "/repo",
        defaultSmokeOptions(child, {
          waitForExit: async () => {
            throw new Error("still running");
          },
          waitForReadyMarker: async () => JSON.stringify({ title: "Unexpected" }),
        }),
      ),
    ).rejects.toThrow("AppImage renderer reported unexpected title: Unexpected");

    expect(child.kill).toHaveBeenCalledTimes(2);
    expect(child.kill).toHaveBeenCalledWith("SIGTERM");
    expect(child.kill).toHaveBeenCalledWith("SIGKILL");
  });

  it("uses command discovery on non-Linux smoke launches without wrapping the process", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();
    const spawnProcess = vi.fn<NonNullable<SmokeTestOptions["spawn"]>>(() => child);

    await smoke.smokeTestAppImage(
      "/repo",
      defaultSmokeOptions(child, {
        hasCommand: undefined,
        platform: "darwin",
        spawn: spawnProcess,
        waitForExit: async () => {
          child.emit("exit", 0, null);
        },
      }),
    );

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
});

describe("AppImage smoke readiness", () => {
  it("accepts a readiness marker discovered by polling", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();

    await withTempDir(async (tempDir) => {
      const readyFile = join(tempDir, "ready.json");
      const markerPromise = smoke.waitForReadyMarker(readyFile, child, 1_000);

      await writeFile(readyFile, readyMarker);

      await expect(markerPromise).resolves.toBe(readyMarker);
    });
  });

  it("keeps polling while the readiness marker is still absent", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();

    await withTempDir(async (tempDir) => {
      const readyFile = join(tempDir, "ready.json");
      vi.useFakeTimers();
      try {
        const markerPromise = smoke.waitForReadyMarker(readyFile, child, 1_000);

        await vi.advanceTimersByTimeAsync(100);
        await writeFile(readyFile, readyMarker);
        await vi.advanceTimersByTimeAsync(100);

        await expect(markerPromise).resolves.toBe(readyMarker);
      } finally {
        vi.clearAllTimers();
        vi.useRealTimers();
      }
    });
  });

  it("ignores duplicate AppImage exit notifications after readiness is settled", async () => {
    const smoke = await loadSmokeScript();
    const child = createStickyChild();

    await withTempDir(async (tempDir) => {
      const readyFile = join(tempDir, "ready.json");
      vi.useFakeTimers();
      try {
        const markerPromise = smoke.waitForReadyMarker(readyFile, child, 1_000);

        await writeFile(readyFile, readyMarker);
        child.emit("exit", 0, null);
        expect(() => child.emit("exit", 0, null)).not.toThrow();
        await expect(markerPromise).resolves.toBe(readyMarker);
        expect(() => child.emit("exit", 0, null)).not.toThrow();
        await vi.advanceTimersByTimeAsync(1_000);
      } finally {
        vi.clearAllTimers();
        vi.useRealTimers();
      }
    });
  });

  it("ignores late AppImage exit failures after readiness is already settled", async () => {
    const smoke = await loadSmokeScript();
    const child = createStickyChild();

    await withTempDir(async (tempDir) => {
      vi.useFakeTimers();
      try {
        const markerPromise = smoke.waitForReadyMarker(join(tempDir, "ready.json"), child, 1_000);

        child.emit("exit", 1, null);
        expect(() => child.emit("exit", 1, null)).not.toThrow();
        await expect(markerPromise).rejects.toThrow(
          "AppImage exited unsuccessfully (code 1, signal null).",
        );
        expect(() => child.emit("exit", 1, null)).not.toThrow();
        await vi.advanceTimersByTimeAsync(1_000);
      } finally {
        vi.clearAllTimers();
        vi.useRealTimers();
      }
    });
  });
});

describe("AppImage smoke readiness failures", () => {
  it.each(["resolves", "rejects"])(
    "preserves diagnostics when a marker read %s before the lifecycle callback runs",
    async (readOutcome) => {
      const smoke = await loadSmokeScript();
      const child = createSmokeChild();
      const markerRead = Promise.withResolvers<string>();
      const readFile = vi.spyOn(fsPromises, "readFile").mockReturnValue(markerRead.promise);
      syncBuiltinESMExports();
      vi.useFakeTimers();
      try {
        const markerPromise = smoke.waitForReadyMarker("/unused/ready.json", child, 1_000);
        child.stdout?.emit("data", "renderer started\n");
        child.stderr?.emit("data", "renderer crashed\n");
        vi.advanceTimersByTime(100);

        if (readOutcome === "resolves") {
          markerRead.resolve(readyMarker);
          child.emit("exit", 1, null);
        } else {
          markerRead.reject(new Error("read failed"));
          // Let rejection propagate through then() first, so catch() is queued
          // before the exit event queues the lifecycle completion callback.
          queueMicrotask(() => child.emit("exit", 1, null));
        }

        await expect(markerPromise).rejects.toMatchObject({
          cause: { message: "AppImage exited unsuccessfully (code 1, signal null)." },
          message:
            "AppImage exited unsuccessfully (code 1, signal null).\nrenderer started\nrenderer crashed\n",
        });
      } finally {
        readFile.mockRestore();
        syncBuiltinESMExports();
        vi.clearAllTimers();
        vi.useRealTimers();
      }
    },
  );

  it.each([
    { code: 1, signal: null },
    { code: null, signal: "SIGSEGV" },
  ])(
    "rejects an existing marker when exit is abnormal ($code, $signal)",
    async ({ code, signal }) => {
      const smoke = await loadSmokeScript();
      const child = createSmokeChild();
      await withTempDir(async (tempDir) => {
        const readyFile = join(tempDir, "ready.json");
        await writeFile(readyFile, readyMarker);
        const markerPromise = smoke.waitForReadyMarker(readyFile, child, 1_000);
        child.emit("exit", code, signal);
        await expect(markerPromise).rejects.toThrow(
          `AppImage exited unsuccessfully (code ${String(code)}, signal ${String(signal)}).`,
        );
      });
    },
  );

  it("rejects a spawn error while waiting for readiness", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();
    await withTempDir(async (tempDir) => {
      const markerPromise = smoke.waitForReadyMarker(join(tempDir, "ready.json"), child, 1_000);
      child.emit("error", new Error("spawn EACCES"));
      await expect(markerPromise).rejects.toThrow("spawn EACCES");
    });
  });

  it("rejects a successful exit that did not produce readiness", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();
    await withTempDir(async (tempDir) => {
      const markerPromise = smoke.waitForReadyMarker(join(tempDir, "ready.json"), child, 1_000);
      child.emit("exit", 0, null);
      await expect(markerPromise).rejects.toThrow(
        "AppImage exited before renderer readiness (code 0, signal null).",
      );
    });
  });

  it("reports captured output when readiness times out", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();

    await withTempDir(async (tempDir) => {
      const markerPromise = smoke.waitForReadyMarker(join(tempDir, "ready.json"), child, 20);

      child.stdout?.emit("data", "renderer started\n");
      child.stderr?.emit("data", "still loading\n");

      await expect(markerPromise).rejects.toThrow(
        "Timed out waiting for AppImage renderer readiness.\nrenderer started\nstill loading\n",
      );
    });
  });

  it("handles missing child output streams while readiness times out", async () => {
    const smoke = await loadSmokeScript();

    await withTempDir(async (tempDir) => {
      await expect(
        smoke.waitForReadyMarker(join(tempDir, "ready.json"), new EventEmitter() as SmokeChild, 20),
      ).rejects.toThrow("Timed out waiting for AppImage renderer readiness.");
    });
  });

  it("rejects unreadable readiness marker paths", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();

    await withTempDir(async (tempDir) => {
      await expect(smoke.waitForReadyMarker(tempDir, child, 1_000)).rejects.toThrow("EISDIR");
    });
  });

  it("reports captured output when the AppImage exits without readiness", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();

    await withTempDir(async (tempDir) => {
      const markerPromise = smoke.waitForReadyMarker(join(tempDir, "ready.json"), child, 1_000);

      child.stderr?.emit("data", "startup failed");
      child.emit("exit", 1, null);

      await expect(markerPromise).rejects.toThrow(
        "AppImage exited unsuccessfully (code 1, signal null).\nstartup failed",
      );
    });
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

  it("accepts a successful exit that happened before waiting", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();
    child.exitCode = 0;
    child.signalCode = null;
    await expect(smoke.waitForExit(child, 20)).resolves.toBeUndefined();
  });

  it.each([
    { exitCode: 1, signalCode: null },
    { exitCode: null, signalCode: "SIGSEGV" as const },
  ])(
    "checks an already-exited child's code $exitCode and signal $signalCode",
    async ({ exitCode, signalCode }) => {
      const smoke = await loadSmokeScript();
      const child = createSmokeChild();
      child.exitCode = exitCode;
      child.signalCode = signalCode;
      const exitPromise = smoke.waitForExit(child, 20);
      await expect(exitPromise).rejects.toThrow(
        `AppImage exited unsuccessfully (code ${String(exitCode)}, signal ${String(signalCode)}).`,
      );
    },
  );

  it("rejects spawn errors while waiting for exit", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();
    const exitPromise = smoke.waitForExit(child, 1_000);
    const error = new Error("spawn ENOENT");
    child.emit("error", error);
    await expect(exitPromise).rejects.toBe(error);
  });
});
