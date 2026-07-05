import { describe, expect, it, vi } from "vitest";
import {
  createSmokeChild,
  loadSmokeScript,
  type SmokeTestOptions,
} from "./appImageSmokeScriptTestHarness.js";

describe("AppImage smoke lifecycle", () => {
  it("does not wait again when the smoke process exits before readiness returns", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();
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

  it("terminates the smoke process and cleans up when the renderer marker is invalid", async () => {
    const smoke = await loadSmokeScript();
    const child = createSmokeChild();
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
    const child = createSmokeChild();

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
    const child = createSmokeChild();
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
});
