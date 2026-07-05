import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  createSmokeChild,
  loadSmokeScript,
  type SmokeTestOptions,
} from "./appImageSmokeScriptTestHarness.js";

describe("AppImage smoke launch helpers", () => {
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
    const child = createSmokeChild();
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
});
