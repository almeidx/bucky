import { EventEmitter } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  loadSmokeScript,
  StickyExitEmitter,
  type SmokeChild,
} from "./appImageSmokeScriptTestHarness.js";

describe("AppImage smoke readiness exit settlement", () => {
  it("ignores duplicate AppImage exit notifications after readiness is settled", async () => {
    const smoke = await loadSmokeScript();
    const tempDir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-test-"));
    const readyFile = join(tempDir, "ready.json");
    const child = new StickyExitEmitter() as SmokeChild;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    vi.useFakeTimers();
    try {
      const markerPromise = smoke.waitForReadyMarker(readyFile, child, 1_000);
      const marker = `${JSON.stringify({ readyAt: "2026-06-13T00:00:00.000Z", title: "Bucky" })}\n`;

      await writeFile(readyFile, marker);
      child.emit("exit", 0, null);
      expect(() => child.emit("exit", 0, null)).not.toThrow();
      await expect(markerPromise).resolves.toBe(marker);
      expect(() => child.emit("exit", 0, null)).not.toThrow();
      await vi.advanceTimersByTimeAsync(1_000);
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
      await rm(tempDir, { force: true, recursive: true });
    }
  });

  it("ignores late AppImage exit failures after readiness is already settled", async () => {
    const smoke = await loadSmokeScript();
    const tempDir = await mkdtemp(join(tmpdir(), "bucky-appimage-smoke-test-"));
    const child = new StickyExitEmitter() as SmokeChild;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    vi.useFakeTimers();
    try {
      const markerPromise = smoke.waitForReadyMarker(join(tempDir, "ready.json"), child, 1_000);

      child.emit("exit", 1, null);
      expect(() => child.emit("exit", 1, null)).not.toThrow();
      await expect(markerPromise).rejects.toThrow(
        "AppImage exited before renderer readiness (code 1, signal null).",
      );
      expect(() => child.emit("exit", 1, null)).not.toThrow();
      await vi.advanceTimersByTimeAsync(1_000);
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
      await rm(tempDir, { force: true, recursive: true });
    }
  });
});
