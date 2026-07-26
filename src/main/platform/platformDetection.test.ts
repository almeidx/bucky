import { dbusMock } from "./platformTestHarnessDbus.js";
import { chmod, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fsMock, withCommands, withCommandScripts } from "./platformTestHarness.js";

describe("platform desktop integration detection", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    vi.clearAllMocks();
    dbusMock.reset();
    fsMock.closeFailPaths.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    process.env.PATH = originalPath;
  });

  it("prefers the desktop portal when FileChooser and OpenURI interfaces are available", async () => {
    await withCommandScripts(
      {
        gdbus:
          "#!/bin/sh\nprintf '%s\\n' 'interface org.freedesktop.portal.FileChooser {' 'interface org.freedesktop.portal.OpenURI {'\nexit 0\n",
        "xdg-open": "#!/bin/sh\nexit 0\n",
      },
      async () => {
        const { detectDesktopIntegration } = await import("./platform.js");

        await expect(detectDesktopIntegration()).resolves.toBe("portal");
      },
    );
  });

  it("falls back to xdg-open when portal introspection is unavailable", async () => {
    await withCommandScripts(
      { gdbus: "#!/bin/sh\nexit 1\n", "xdg-open": "#!/bin/sh\nexit 0\n" },
      async () => {
        const { detectDesktopIntegration } = await import("./platform.js");

        await expect(detectDesktopIntegration()).resolves.toBe("xdg-open");
      },
    );
  });

  it("falls back to xdg-open when portal introspection times out", async () => {
    await withCommandScripts(
      {
        gdbus: "#!/bin/sh\nexit 0\n",
        "xdg-open": "#!/bin/sh\nexit 0\n",
      },
      async () => {
        const { runCommandOutput } = await import("./platformCommands.js");
        vi.mocked(runCommandOutput).mockResolvedValueOnce({ ok: false, stdout: "" });
        const { detectDesktopIntegration } = await import("./platform.js");

        await expect(detectDesktopIntegration()).resolves.toBe("xdg-open");
      },
    );
  });

  it("falls back to xdg-open when portal introspection cannot spawn", async () => {
    await withCommandScripts({ "xdg-open": "#!/bin/sh\nexit 0\n" }, async (root) => {
      await mkdir(join(root, "gdbus"));
      await chmod(join(root, "gdbus"), 0o755);
      const { detectDesktopIntegration } = await import("./platform.js");

      await expect(detectDesktopIntegration()).resolves.toBe("xdg-open");
    });
  });

  it("falls back to xdg-open when portal introspection lacks required interfaces", async () => {
    await withCommandScripts(
      {
        gdbus:
          "#!/bin/sh\nprintf '%s\\n' 'interface org.freedesktop.portal.FileChooser {'\nexit 0\n",
        "xdg-open": "#!/bin/sh\nexit 0\n",
      },
      async () => {
        const { detectDesktopIntegration } = await import("./platform.js");

        await expect(detectDesktopIntegration()).resolves.toBe("xdg-open");
      },
    );
  });

  it("falls back to xdg-open when the portal is unavailable", async () => {
    await withCommands(["xdg-open"], async () => {
      const { detectDesktopIntegration } = await import("./platform.js");

      await expect(detectDesktopIntegration()).resolves.toBe("xdg-open");
    });
  });

  it("uses Electron shell integration when no desktop commands are available", async () => {
    await withCommands([], async () => {
      const { detectDesktopIntegration } = await import("./platform.js");

      await expect(detectDesktopIntegration()).resolves.toBe("electron-shell");
    });
  });

  it("uses Electron shell integration when PATH is unavailable", async () => {
    delete process.env.PATH;
    const { detectDesktopIntegration } = await import("./platform.js");

    await expect(detectDesktopIntegration()).resolves.toBe("electron-shell");
  });
});
