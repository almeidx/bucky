import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);
const scriptPath = "scripts/electron-e2e.sh";

describe("Electron E2E script", () => {
  it("keeps shell syntax valid", async () => {
    await expect(execFileAsync("bash", ["-n", scriptPath])).resolves.toBeDefined();
  });

  it("builds app bundles and repairs the Electron binary before Playwright", async () => {
    const script = await readFile(scriptPath, "utf8");
    const buildMainIndex = script.indexOf("pnpm run build:main");
    const buildRendererIndex = script.indexOf("pnpm run build:renderer");
    const ensureElectronIndex = script.indexOf("node scripts/ensure-electron-binary.mjs");
    const playwrightIndex = script.indexOf("pnpm exec playwright test");

    expect(buildMainIndex).toBeGreaterThan(-1);
    expect(buildRendererIndex).toBeGreaterThan(buildMainIndex);
    expect(ensureElectronIndex).toBeGreaterThan(buildRendererIndex);
    expect(playwrightIndex).toBeGreaterThan(ensureElectronIndex);
    expect(script).toContain("export BUCKY_E2E_MOCK=1");
    expect(script).toContain("export NODE_ENV=test");
  });

  it("runs Linux E2E under Xvfb when no display is available", async () => {
    const script = await readFile(scriptPath, "utf8");

    expect(script).toContain('[[ "$(uname -s)" == "Linux" && -z "${DISPLAY:-}" ]]');
    expect(script).toContain("command -v xvfb-run");
    expect(script).toContain("unset WAYLAND_DISPLAY");
    expect(script).toContain(
      'export ELECTRON_OZONE_PLATFORM_HINT="${ELECTRON_OZONE_PLATFORM_HINT:-x11}"',
    );
    expect(script).toContain('export GDK_BACKEND="${GDK_BACKEND:-x11}"');
    expect(script).toContain('exec xvfb-run -a pnpm exec playwright test "$@"');
    expect(script).toContain('exec pnpm exec playwright test "$@"');
  });
});
