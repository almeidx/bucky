import { dbusMock } from "./platformTestHarnessDbus.js";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  childProcessMock,
  disappearingPortalOpenUriScript,
  electronMock,
  failingPortalOpenUriScript,
  fsMock,
  portalIntrospectionScript,
  portalOpenUriScript,
  withCommandScripts,
} from "./platformTestHarness.js";

const originalPath = process.env.PATH;
const originalPlatformLog = process.env.BUCKY_PLATFORM_LOG;
const originalPortalTimeout = process.env.BUCKY_PORTAL_RESPONSE_TIMEOUT_MS;

const reportPath = "/tmp/downloads/report.txt";
const reportDirectory = "/tmp/downloads";

async function makeUnspawnable(root: string, command: string): Promise<void> {
  await mkdir(join(root, command));
  await chmod(join(root, command), 0o755);
}

function restoreEnv(name: string, original: string | undefined): void {
  if (original === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = original;
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  dbusMock.reset();
  fsMock.closeFailPaths.clear();
  fsMock.lstatFailPaths.clear();
  childProcessMock.errorNextPortalCallSpawn = false;
  childProcessMock.throwNextPortalCallSpawn = false;
});

afterEach(() => {
  vi.useRealTimers();
  process.env.PATH = originalPath;
  restoreEnv("BUCKY_PLATFORM_LOG", originalPlatformLog);
  restoreEnv("BUCKY_PORTAL_RESPONSE_TIMEOUT_MS", originalPortalTimeout);
});

describe("platform desktop integration detection", () => {
  const detectionCases: {
    expected: string;
    prepare?: (root: string) => Promise<void>;
    scripts: Record<string, string>;
    when: string;
  }[] = [
    {
      when: "FileChooser and OpenURI portal interfaces are available",
      scripts: { gdbus: portalIntrospectionScript(), "xdg-open": "#!/bin/sh\nexit 0\n" },
      expected: "portal",
    },
    {
      when: "portal introspection is unavailable",
      scripts: { gdbus: "#!/bin/sh\nexit 1\n", "xdg-open": "#!/bin/sh\nexit 0\n" },
      expected: "xdg-open",
    },
    {
      when: "portal introspection times out",
      scripts: { gdbus: "#!/bin/sh\nexit 0\n", "xdg-open": "#!/bin/sh\nexit 0\n" },
      async prepare() {
        const { runCommandOutput } = await import("./platformCommands.js");
        vi.mocked(runCommandOutput).mockResolvedValueOnce({ ok: false, stdout: "" });
      },
      expected: "xdg-open",
    },
    {
      when: "portal introspection cannot spawn",
      scripts: { "xdg-open": "#!/bin/sh\nexit 0\n" },
      prepare: async (root) => makeUnspawnable(root, "gdbus"),
      expected: "xdg-open",
    },
    {
      when: "portal introspection lacks required interfaces",
      scripts: {
        gdbus:
          "#!/bin/sh\nprintf '%s\\n' 'interface org.freedesktop.portal.FileChooser {'\nexit 0\n",
        "xdg-open": "#!/bin/sh\nexit 0\n",
      },
      expected: "xdg-open",
    },
    {
      when: "the portal is unavailable",
      scripts: { "xdg-open": "#!/bin/sh\nexit 0\n" },
      expected: "xdg-open",
    },
    {
      when: "no desktop commands are available",
      scripts: {},
      expected: "electron-shell",
    },
  ];

  it.each(detectionCases)(
    "detects $expected when $when",
    async ({ expected, prepare, scripts }) => {
      await withCommandScripts(scripts, async (root) => {
        await prepare?.(root);
        const { detectDesktopIntegration } = await import("./platform.js");

        await expect(detectDesktopIntegration()).resolves.toBe(expected);
      });
    },
  );

  it("uses Electron shell integration when PATH is unavailable", async () => {
    delete process.env.PATH;
    const { detectDesktopIntegration } = await import("./platform.js");

    await expect(detectDesktopIntegration()).resolves.toBe("electron-shell");
  });
});

describe("platform xdg-open integration", () => {
  it("uses xdg-open for open and reveal when available", async () => {
    await withCommandScripts(
      {
        "xdg-open": '#!/bin/sh\nprintf \'%s\\n\' "$1" >> "$BUCKY_PLATFORM_LOG"\nexit 0\n',
      },
      async (root) => {
        const logPath = join(root, "calls.log");
        process.env.BUCKY_PLATFORM_LOG = logPath;
        const { openPath, revealPath } = await import("./platform.js");

        await revealPath(reportPath);
        await openPath(reportPath);

        await expect(readFile(logPath, "utf8")).resolves.toBe(
          `${reportDirectory}\n${reportPath}\n`,
        );
        expect(electronMock.showItemInFolder).not.toHaveBeenCalled();
        expect(electronMock.openPath).not.toHaveBeenCalled();
      },
    );
  });

  const shellFallbackCases: {
    prepare?: (root: string) => Promise<void>;
    scripts: Record<string, string>;
    when: string;
  }[] = [
    {
      when: "xdg-open fails",
      scripts: { "xdg-open": "#!/bin/sh\nexit 1\n" },
    },
    {
      when: "xdg-open cannot spawn",
      scripts: {},
      prepare: async (root) => makeUnspawnable(root, "xdg-open"),
    },
  ];

  it.each(shellFallbackCases)(
    "falls back to Electron shell when $when",
    async ({ prepare, scripts }) => {
      await withCommandScripts(scripts, async (root) => {
        await prepare?.(root);
        const { openPath, revealPath } = await import("./platform.js");

        await revealPath(reportPath);
        await openPath(reportPath);

        expect(electronMock.showItemInFolder).toHaveBeenCalledWith(reportPath);
        expect(electronMock.openPath).toHaveBeenCalledWith(reportPath);
      });
    },
  );

  it("surfaces Electron open errors after portal and xdg-open fallbacks fail", async () => {
    await withCommandScripts({ "xdg-open": "#!/bin/sh\nexit 1\n" }, async () => {
      electronMock.openPath.mockResolvedValueOnce("No handler for file type.");
      const { openPath } = await import("./platform.js");

      await expect(openPath(reportPath)).rejects.toThrow("No handler for file type.");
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
      fsMock.lstatFailPaths.add(existing);
      await expect(localPathExists(existing)).rejects.toMatchObject({ code: "EACCES" });
    });
  });
});

describe("platform desktop portal OpenURI integration", () => {
  it("uses the desktop portal for local open and reveal when OpenURI is available", async () => {
    await withCommandScripts({ gdbus: portalOpenUriScript() }, async (root) => {
      const path = join(root, "report.txt");
      await writeFile(path, "hello");
      const logPath = join(root, "portal-calls.log");
      process.env.BUCKY_PLATFORM_LOG = logPath;
      const { openPath, revealPath } = await import("./platform.js");

      await revealPath(path);
      await openPath(path);

      const log = await readFile(logPath, "utf8");
      expect(log).toContain("org.freedesktop.portal.OpenURI.OpenDirectory bytes=5");
      expect(log).toContain("org.freedesktop.portal.OpenURI.OpenFile bytes=5");
      expect(electronMock.showItemInFolder).not.toHaveBeenCalled();
      expect(electronMock.openPath).not.toHaveBeenCalled();
    });
  });

  it("keeps successful portal OpenURI handoff when local file close fails", async () => {
    await withCommandScripts({ gdbus: portalOpenUriScript() }, async (root) => {
      const path = join(root, "report.txt");
      await writeFile(path, "hello");
      fsMock.closeFailPaths.add(path);
      const logPath = join(root, "portal-calls.log");
      process.env.BUCKY_PLATFORM_LOG = logPath;
      const { openPath } = await import("./platform.js");

      await openPath(path);

      await expect(readFile(logPath, "utf8")).resolves.toContain(
        "org.freedesktop.portal.OpenURI.OpenFile bytes=5",
      );
      expect(electronMock.openPath).not.toHaveBeenCalled();
    });
  });

  it.each([
    {
      when: "portal OpenURI cannot open the local file",
      script: portalOpenUriScript,
      localFile: false,
      reveals: true,
    },
    {
      when: "portal OpenURI calls fail after opening the local file",
      script: failingPortalOpenUriScript,
      localFile: true,
      reveals: true,
    },
    {
      when: "portal OpenURI cannot spawn after introspection",
      script: disappearingPortalOpenUriScript,
      localFile: true,
      reveals: false,
    },
    {
      when: "portal OpenURI spawn throws after opening the local file",
      script: portalOpenUriScript,
      localFile: true,
      reveals: false,
      inject: () => {
        childProcessMock.throwNextPortalCallSpawn = true;
      },
    },
    {
      when: "portal OpenURI emits a child process error",
      script: portalOpenUriScript,
      localFile: true,
      reveals: false,
      inject: () => {
        childProcessMock.errorNextPortalCallSpawn = true;
      },
    },
  ])("falls back to Electron shell when $when", async ({ inject, localFile, reveals, script }) => {
    await withCommandScripts({ gdbus: script() }, async (root) => {
      const path = localFile ? join(root, "report.txt") : "/tmp/downloads/missing.txt";
      if (localFile) {
        await writeFile(path, "hello");
      }
      inject?.();
      const { openPath, revealPath } = await import("./platform.js");

      if (reveals) {
        await revealPath(path);
      }
      await openPath(path);

      expect(electronMock.showItemInFolder.mock.calls).toEqual(reveals ? [[path]] : []);
      expect(electronMock.openPath).toHaveBeenCalledWith(path);
    });
  });
});

describe("platform desktop portal OpenURI options", () => {
  it("serializes portal OpenURI boolean options when present", async () => {
    await withCommandScripts({ gdbus: portalOpenUriScript() }, async (root) => {
      const path = join(root, "report.txt");
      await writeFile(path, "hello");
      const logPath = join(root, "portal-calls.log");
      process.env.BUCKY_PLATFORM_LOG = logPath;
      const { openPath } = await import("./platform.js");

      dbusMock.overrideNextStringVariant("b", true);
      await openPath(path);
      dbusMock.overrideNextStringVariant("b", false);
      await openPath(path);

      const log = await readFile(logPath, "utf8");
      expect(log).toContain("'handle_token': <true>");
      expect(log).toContain("'handle_token': <false>");
      expect(electronMock.openPath).not.toHaveBeenCalled();
    });
  });

  it("serializes non-string portal OpenURI string options defensively", async () => {
    await withCommandScripts({ gdbus: portalOpenUriScript() }, async (root) => {
      const path = join(root, "report.txt");
      await writeFile(path, "hello");
      const logPath = join(root, "portal-calls.log");
      process.env.BUCKY_PLATFORM_LOG = logPath;
      const { openPath } = await import("./platform.js");

      dbusMock.overrideNextStringVariant("s", 42);
      await openPath(path);

      await expect(readFile(logPath, "utf8")).resolves.toContain("'handle_token': <'42'>");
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
