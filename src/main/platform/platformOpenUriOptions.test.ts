import { dbusMock } from "./platformTestHarnessDbus.js";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  childProcessMock,
  electronMock,
  fsMock,
  portalOpenUriScript,
  withCommandScripts,
} from "./platformTestHarness.js";

describe("platform desktop portal OpenURI options", () => {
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

  it("serializes portal OpenURI boolean options when present", async () => {
    await withCommandScripts({ gdbus: portalOpenUriScript() }, async (root) => {
      const path = join(root, "report.txt");
      await writeFile(path, "hello");
      process.env.BUCKY_PLATFORM_LOG = join(root, "portal-calls.log");
      const { openPath } = await import("./platform.js");

      dbusMock.overrideNextStringVariant("b", true);
      await openPath(path);
      dbusMock.overrideNextStringVariant("b", false);
      await openPath(path);

      const log = await readFile(process.env.BUCKY_PLATFORM_LOG, "utf8");
      expect(log).toContain("'handle_token': <true>");
      expect(log).toContain("'handle_token': <false>");
      expect(electronMock.openPath).not.toHaveBeenCalled();
    });
  });

  it("serializes non-string portal OpenURI string options defensively", async () => {
    await withCommandScripts({ gdbus: portalOpenUriScript() }, async (root) => {
      const path = join(root, "report.txt");
      await writeFile(path, "hello");
      process.env.BUCKY_PLATFORM_LOG = join(root, "portal-calls.log");
      const { openPath } = await import("./platform.js");

      dbusMock.overrideNextStringVariant("s", 42);
      await openPath(path);

      await expect(readFile(process.env.BUCKY_PLATFORM_LOG, "utf8")).resolves.toContain(
        "'handle_token': <'42'>",
      );
      expect(electronMock.openPath).not.toHaveBeenCalled();
    });
  });

  it("falls back when portal OpenURI option serialization is unsupported", async () => {
    await withCommandScripts({ gdbus: portalOpenUriScript() }, async (root) => {
      const path = join(root, "report.txt");
      await writeFile(path, "hello");
      dbusMock.overrideNextStringVariant("ay", Buffer.from("invalid"));
      const { openPath } = await import("./platform.js");

      await openPath(path);

      expect(electronMock.openPath).toHaveBeenCalledWith(path);
    });
  });
});
