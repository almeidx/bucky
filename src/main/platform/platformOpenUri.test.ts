import { dbusMock } from "./platformTestHarnessDbus.js";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  childProcessMock,
  disappearingPortalOpenUriScript,
  electronMock,
  failingPortalOpenUriScript,
  fsMock,
  portalOpenUriScript,
  withCommandScripts,
} from "./platformTestHarness.js";

describe("platform desktop portal OpenURI integration", () => {
  const originalPath = process.env.PATH;
  const originalPlatformLog = process.env.BUCKY_PLATFORM_LOG;

  beforeEach(() => {
    vi.clearAllMocks();
    dbusMock.reset();
    fsMock.closeFailPaths.clear();
    childProcessMock.errorNextPortalCallSpawn = false;
    childProcessMock.throwNextPortalCallSpawn = false;
  });

  afterEach(() => {
    vi.useRealTimers();
    process.env.PATH = originalPath;
    if (originalPlatformLog === undefined) {
      delete process.env.BUCKY_PLATFORM_LOG;
    } else {
      process.env.BUCKY_PLATFORM_LOG = originalPlatformLog;
    }
  });

  it("uses the desktop portal for local open and reveal when OpenURI is available", async () => {
    await withCommandScripts({ gdbus: portalOpenUriScript() }, async (root) => {
      const path = join(root, "report.txt");
      await writeFile(path, "hello");
      process.env.BUCKY_PLATFORM_LOG = join(root, "portal-calls.log");
      const { openPath, revealPath } = await import("./platform.js");

      await revealPath(path);
      await openPath(path);

      await expect(readFile(process.env.BUCKY_PLATFORM_LOG, "utf8")).resolves.toContain(
        "org.freedesktop.portal.OpenURI.OpenDirectory bytes=5",
      );
      await expect(readFile(process.env.BUCKY_PLATFORM_LOG, "utf8")).resolves.toContain(
        "org.freedesktop.portal.OpenURI.OpenFile bytes=5",
      );
      expect(electronMock.showItemInFolder).not.toHaveBeenCalled();
      expect(electronMock.openPath).not.toHaveBeenCalled();
    });
  });

  it("keeps successful portal OpenURI handoff when local file close fails", async () => {
    await withCommandScripts({ gdbus: portalOpenUriScript() }, async (root) => {
      const path = join(root, "report.txt");
      await writeFile(path, "hello");
      fsMock.closeFailPaths.add(path);
      process.env.BUCKY_PLATFORM_LOG = join(root, "portal-calls.log");
      const { openPath } = await import("./platform.js");

      await openPath(path);

      await expect(readFile(process.env.BUCKY_PLATFORM_LOG, "utf8")).resolves.toContain(
        "org.freedesktop.portal.OpenURI.OpenFile bytes=5",
      );
      expect(electronMock.openPath).not.toHaveBeenCalled();
    });
  });

  it("falls back when portal OpenURI cannot open the local file", async () => {
    await withCommandScripts({ gdbus: portalOpenUriScript() }, async () => {
      const { openPath, revealPath } = await import("./platform.js");

      await revealPath("/tmp/downloads/missing.txt");
      await openPath("/tmp/downloads/missing.txt");

      expect(electronMock.showItemInFolder).toHaveBeenCalledWith("/tmp/downloads/missing.txt");
      expect(electronMock.openPath).toHaveBeenCalledWith("/tmp/downloads/missing.txt");
    });
  });

  it("falls back when portal OpenURI calls fail after opening the local file", async () => {
    await withCommandScripts({ gdbus: failingPortalOpenUriScript() }, async (root) => {
      const path = join(root, "report.txt");
      await writeFile(path, "hello");
      const { openPath, revealPath } = await import("./platform.js");

      await revealPath(path);
      await openPath(path);

      expect(electronMock.showItemInFolder).toHaveBeenCalledWith(path);
      expect(electronMock.openPath).toHaveBeenCalledWith(path);
    });
  });

  it("falls back when portal OpenURI cannot spawn after introspection", async () => {
    await withCommandScripts({ gdbus: disappearingPortalOpenUriScript() }, async (root) => {
      const path = join(root, "report.txt");
      await writeFile(path, "hello");
      const { openPath } = await import("./platform.js");

      await openPath(path);

      expect(electronMock.openPath).toHaveBeenCalledWith(path);
    });
  });

  it("falls back when portal OpenURI spawn throws after opening the local file", async () => {
    await withCommandScripts({ gdbus: portalOpenUriScript() }, async (root) => {
      const path = join(root, "report.txt");
      await writeFile(path, "hello");
      childProcessMock.throwNextPortalCallSpawn = true;
      const { openPath } = await import("./platform.js");

      await openPath(path);

      expect(electronMock.openPath).toHaveBeenCalledWith(path);
    });
  });

  it("falls back when portal OpenURI emits a child process error", async () => {
    await withCommandScripts({ gdbus: portalOpenUriScript() }, async (root) => {
      const path = join(root, "report.txt");
      await writeFile(path, "hello");
      childProcessMock.errorNextPortalCallSpawn = true;
      const { openPath } = await import("./platform.js");

      await openPath(path);

      expect(electronMock.openPath).toHaveBeenCalledWith(path);
    });
  });
});
