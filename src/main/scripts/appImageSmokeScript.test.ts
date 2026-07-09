import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { loadSmokeScript } from "./appImageSmokeScriptTestHarness.js";

const execFileAsync = promisify(execFile);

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
    expect(script).toContain("BUCKY_APPIMAGE_READY_TIMEOUT_MS");
    expect(script).toContain("xvfb-run");
    expect(script).toContain("--ozone-platform=x11");
    expect(script).toContain("--no-sandbox");
  });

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
});
