import { execFile } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);

type SmokeChild = EventEmitter & {
  stderr?: EventEmitter;
  stdout?: EventEmitter;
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
  waitForReadyMarker(path: string, child: SmokeChild, timeoutMs: number): Promise<string>;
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
    const packageIndex = workflow.indexOf("pnpm run package:appimage:prepared");
    const verifyIndex = workflow.indexOf("pnpm run verify:appimage");
    const smokeIndex = workflow.indexOf("pnpm run test:appimage");
    const uploadIndex = workflow.indexOf("Upload AppImage artifact");

    expect(packageMetadata.scripts["test:appimage"]).toBe("node scripts/appimage-smoke.mjs");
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
  });

  it("builds an Xvfb-backed Linux AppImage command", async () => {
    const smoke = await loadSmokeScript();

    expect(
      smoke.appImageSmokeCommand("/tmp/Bucky.AppImage", true, "linux", ["--user-data-dir=/tmp/u"]),
    ).toEqual({
      args: ["-a", "/tmp/Bucky.AppImage", "--ozone-platform=x11", "--user-data-dir=/tmp/u"],
      command: "xvfb-run",
    });
    expect(smoke.appImageSmokeCommand("/tmp/Bucky.AppImage", false, "linux")).toEqual({
      args: ["--ozone-platform=x11"],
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
});

async function loadSmokeScript(): Promise<SmokeModule> {
  return (await import(
    new URL("../../scripts/appimage-smoke.mjs", import.meta.url).href
  )) as SmokeModule;
}
