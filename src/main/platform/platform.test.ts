import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { electronMock, withCommandScripts } from "./platformTestHarness.js";

describe("platform integration helpers", () => {
  const originalPath = process.env.PATH;
  const originalPlatformLog = process.env.BUCKY_PLATFORM_LOG;
  const originalPortalTimeout = process.env.BUCKY_PORTAL_RESPONSE_TIMEOUT_MS;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    process.env.PATH = originalPath;
    if (originalPlatformLog === undefined) {
      delete process.env.BUCKY_PLATFORM_LOG;
    } else {
      process.env.BUCKY_PLATFORM_LOG = originalPlatformLog;
    }
    if (originalPortalTimeout === undefined) {
      delete process.env.BUCKY_PORTAL_RESPONSE_TIMEOUT_MS;
    } else {
      process.env.BUCKY_PORTAL_RESPONSE_TIMEOUT_MS = originalPortalTimeout;
    }
  });

  it("uses xdg-open for open and reveal when available", async () => {
    await withCommandScripts(
      {
        "xdg-open": '#!/bin/sh\nprintf \'%s\\n\' "$1" >> "$BUCKY_PLATFORM_LOG"\nexit 0\n',
      },
      async (root) => {
        const logPath = join(root, "calls.log");
        process.env.BUCKY_PLATFORM_LOG = logPath;
        const { openPath, revealPath } = await import("./platform.js");

        await revealPath("/tmp/downloads/report.txt");
        await openPath("/tmp/downloads/report.txt");

        await expect(readFile(logPath, "utf8")).resolves.toBe(
          "/tmp/downloads\n/tmp/downloads/report.txt\n",
        );
        expect(electronMock.showItemInFolder).not.toHaveBeenCalled();
        expect(electronMock.openPath).not.toHaveBeenCalled();
      },
    );
  });

  it("falls back to Electron shell when xdg-open fails", async () => {
    await withCommandScripts({ "xdg-open": "#!/bin/sh\nexit 1\n" }, async () => {
      const { openPath, revealPath } = await import("./platform.js");

      await revealPath("/tmp/downloads/report.txt");
      await openPath("/tmp/downloads/report.txt");

      expect(electronMock.showItemInFolder).toHaveBeenCalledWith("/tmp/downloads/report.txt");
      expect(electronMock.openPath).toHaveBeenCalledWith("/tmp/downloads/report.txt");
    });
  });

  it("falls back to Electron shell when xdg-open cannot spawn", async () => {
    await withCommandScripts({}, async (root) => {
      await mkdir(join(root, "xdg-open"));
      await chmod(join(root, "xdg-open"), 0o755);
      const { openPath, revealPath } = await import("./platform.js");

      await revealPath("/tmp/downloads/report.txt");
      await openPath("/tmp/downloads/report.txt");

      expect(electronMock.showItemInFolder).toHaveBeenCalledWith("/tmp/downloads/report.txt");
      expect(electronMock.openPath).toHaveBeenCalledWith("/tmp/downloads/report.txt");
    });
  });

  it("surfaces Electron open errors after portal and xdg-open fallbacks fail", async () => {
    await withCommandScripts({ "xdg-open": "#!/bin/sh\nexit 1\n" }, async () => {
      electronMock.openPath.mockResolvedValueOnce("No handler for file type.");
      const { openPath } = await import("./platform.js");

      await expect(openPath("/tmp/downloads/report.txt")).rejects.toThrow(
        "No handler for file type.",
      );
    });
  });

  it("checks local path existence for download conflict preflights", async () => {
    await withCommandScripts({}, async (root) => {
      const existing = join(root, "existing.txt");
      const missing = join(root, "missing.txt");
      await writeFile(existing, "local");
      const { localPathExists } = await import("./platform.js");

      await expect(localPathExists(existing)).resolves.toBe(true);
      await expect(localPathExists(missing)).resolves.toBe(false);
    });
  });
});
