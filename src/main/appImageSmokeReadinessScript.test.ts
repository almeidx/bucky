import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { describe, expect, it, vi } from "vitest";
import { createSmokeChild, loadSmokeScript } from "./appImageSmokeScriptTestHarness.js";

describe("AppImage smoke readiness helpers", () => {
  it("accepts a readiness marker when the AppImage exits before the polling interval", async () => {
    const smoke = await loadSmokeScript();
    const tempDir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-test-"));
    const readyFile = join(tempDir, "ready.json");
    const child = createSmokeChild();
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

  it("ignores readiness timeouts after an exit marker has already settled", async () => {
    const smoke = await loadSmokeScript();
    const tempDir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-test-"));
    const readyFile = join(tempDir, "ready.json");
    const child = createSmokeChild();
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
    const child = createSmokeChild();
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
    const child = createSmokeChild();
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
    const child = createSmokeChild();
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
});
