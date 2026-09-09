import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const smokeScriptPath = fileURLToPath(
  new URL("../../../scripts/appimage-smoke.mjs", import.meta.url),
);
const successMessage = "Verified AppImage launches renderer and exits:";
const writeReadyMarker = 'printf "%s\\n" \'{"title":"Bucky"}\' > "$BUCKY_E2E_READY_FILE"';

async function runSmokeCommand(appImageContents: string) {
  const root = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-command-"));
  try {
    await mkdir(join(root, "release"));
    await writeFile(
      join(root, "package.json"),
      JSON.stringify({ build: { productName: "Bucky" }, name: "bucky", version: "0.1.0" }),
    );
    await writeFile(join(root, "release", "Bucky-0.1.0.AppImage"), appImageContents, {
      mode: 0o755,
    });

    return spawnSync(process.execPath, [smokeScriptPath], {
      cwd: root,
      encoding: "utf8",
      env: {
        ...process.env,
        BUCKY_APPIMAGE_READY_TIMEOUT_MS: "10000",
        // Keep host xvfb-run installations out of the fixture's command discovery.
        PATH: root,
        TMPDIR: root,
      },
      killSignal: "SIGKILL",
      timeout: 15_000,
    });
  } finally {
    await rm(root, { force: true, recursive: true });
  }
}

describe("AppImage smoke command exit status", () => {
  it("exits successfully after readiness and normal process termination", async () => {
    const result = await runSmokeCommand(["#!/bin/sh", writeReadyMarker, "exit 0", ""].join("\n"));

    expect(result.error).toBeUndefined();
    expect(result.signal).toBeNull();
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(successMessage);
  });

  it.each([
    { diagnostic: "code 1", exitCommand: "exit 1", scenario: "a nonzero exit" },
    { diagnostic: "SIGTERM", exitCommand: "kill -TERM $$", scenario: "termination by a signal" },
  ])(
    "exits nonzero when readiness is followed by $scenario",
    async ({ diagnostic, exitCommand }) => {
      const result = await runSmokeCommand(
        ["#!/bin/sh", writeReadyMarker, exitCommand, ""].join("\n"),
      );

      expect(result.error).toBeUndefined();
      expect(result.signal).toBeNull();
      expect(result.status).toBe(1);
      expect(result.stdout).not.toContain(successMessage);
      expect(result.stderr).toContain(diagnostic);
    },
  );

  it("exits nonzero when the executable's interpreter cannot be spawned", async () => {
    const result = await runSmokeCommand("#!/bucky-smoke-fixture-missing-interpreter\n");

    expect(result.error).toBeUndefined();
    expect(result.signal).toBeNull();
    expect(result.status).toBe(1);
    expect(result.stdout).not.toContain(successMessage);
    expect(result.stderr).toContain("ENOENT");
  });
});
