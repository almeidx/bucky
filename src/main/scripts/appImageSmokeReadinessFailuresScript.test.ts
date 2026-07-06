import { EventEmitter } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  createSmokeChild,
  loadSmokeScript,
  type SmokeChild,
} from "./appImageSmokeScriptTestHarness.js";

describe("AppImage smoke readiness failures", () => {
  it("reports captured output when readiness times out", async () => {
    const smoke = await loadSmokeScript();
    const tempDir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-test-"));
    const child = createSmokeChild();
    try {
      const markerPromise = smoke.waitForReadyMarker(join(tempDir, "ready.json"), child, 20);

      child.stdout?.emit("data", "renderer started\n");
      child.stderr?.emit("data", "still loading\n");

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
    const child = createSmokeChild();
    try {
      await expect(smoke.waitForReadyMarker(tempDir, child, 1_000)).rejects.toThrow("EISDIR");
    } finally {
      await rm(tempDir, { force: true, recursive: true });
    }
  });

  it("reports captured output when the AppImage exits without readiness", async () => {
    const smoke = await loadSmokeScript();
    const tempDir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-test-"));
    const child = createSmokeChild();
    try {
      const markerPromise = smoke.waitForReadyMarker(join(tempDir, "ready.json"), child, 1_000);

      child.stderr?.emit("data", "startup failed");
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
