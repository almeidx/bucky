import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { EventEmitter } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChildProcess, SpawnOptions } from "node:child_process";

const electronMock = vi.hoisted(() => ({
  showItemInFolder: vi.fn<(path: string) => void>(),
  openPath: vi.fn<(path: string) => Promise<string>>(async () => ""),
  showOpenDialog:
    vi.fn<(options: unknown) => Promise<{ canceled: boolean; filePaths: string[] }>>(),
  showSaveDialog: vi.fn<(options: unknown) => Promise<{ canceled: boolean; filePath?: string }>>(),
}));

const fsMock = vi.hoisted(() => ({
  closeFailPaths: new Set<string>(),
}));

const childProcessMock = vi.hoisted(() => ({
  errorNextPortalCallSpawn: false,
  throwNextPortalCallSpawn: false,
}));

const dbusMock = vi.hoisted(() => {
  type Listener = (...args: unknown[]) => void;

  class MockEmitter {
    private readonly listeners = new Map<string, Set<Listener>>();

    once(event: string, listener: Listener): this {
      const wrapped = (...args: unknown[]) => {
        this.off(event, wrapped);
        listener(...args);
      };
      return this.on(event, wrapped);
    }

    on(event: string, listener: Listener): this {
      let listeners = this.listeners.get(event);
      if (!listeners) {
        listeners = new Set();
        this.listeners.set(event, listeners);
      }
      listeners.add(listener);
      return this;
    }

    off(event: string, listener: Listener): this {
      this.listeners.get(event)?.delete(listener);
      return this;
    }

    emit(event: string, ...args: unknown[]): void {
      for (const listener of this.listeners.get(event) ?? []) {
        listener(...args);
      }
    }
  }

  class Variant {
    signature: string;
    value: unknown;

    constructor(signature: string, value: unknown) {
      if (signature === "s" && nextStringVariantOverride) {
        const override = nextStringVariantOverride;
        nextStringVariantOverride = undefined;
        this.signature = override.signature;
        this.value = override.value;
        return;
      }
      this.signature = signature;
      this.value = value;
    }
  }

  interface QueuedResponse {
    response: number;
    uris: unknown;
  }

  interface PortalCall {
    method: string;
    args: unknown[];
  }

  interface PortalProxy {
    getInterface(name: string): unknown;
  }

  type FakeBus = MockEmitter & {
    disconnect: () => void;
    getProxyObject: (destination: string, path: string) => Promise<PortalProxy>;
  };

  const calls: PortalCall[] = [];
  const responses: QueuedResponse[] = [];
  const requests = new Map<string, MockEmitter>();
  let failNext = false;
  let failNextRequest = false;
  let failNextRequestWithError = false;
  let suppressNextResponse = false;
  let returnArrayHandle = false;
  let returnMalformedHandle = false;
  let nextStringVariantOverride: { signature: string; value: unknown } | undefined;
  let handleIndex = 0;

  const nextHandle = (): string => {
    handleIndex += 1;
    return `/org/freedesktop/portal/desktop/request/test/${handleIndex}`;
  };

  const emitResponse = (request: MockEmitter): void => {
    const response = responses.shift() ?? { response: 0, uris: [] };
    setTimeout(() => {
      request.emit("Response", response.response, {
        uris: new Variant("as", response.uris),
      });
    }, 0);
  };

  const callPortal = async (
    method: string,
    args: unknown[],
    request: MockEmitter,
    bus: MockEmitter,
  ) => {
    if (failNext) {
      failNext = false;
      throw new Error("Portal unavailable");
    }
    if (returnMalformedHandle) {
      returnMalformedHandle = false;
      return 12;
    }
    const handle = nextHandle();
    requests.set(handle, request);
    calls.push({ method, args });
    if (failNextRequest) {
      failNextRequest = false;
      setTimeout(() => {
        bus.emit("error", "Portal request failed");
      }, 0);
    } else if (failNextRequestWithError) {
      failNextRequestWithError = false;
      setTimeout(() => {
        bus.emit("error", new Error("Portal request failed"));
      }, 0);
    } else if (suppressNextResponse) {
      suppressNextResponse = false;
    } else {
      emitResponse(request);
    }
    if (returnArrayHandle) {
      returnArrayHandle = false;
      return [handle];
    }
    return handle;
  };

  const sessionBus = vi.fn<() => FakeBus>(() => {
    const bus = new MockEmitter() as FakeBus;
    bus.disconnect = vi.fn<() => void>();
    bus.getProxyObject = vi.fn<(destination: string, path: string) => Promise<PortalProxy>>(
      async (_destination: string, path: string) => {
        if (path === "/org/freedesktop/portal/desktop") {
          return {
            getInterface(name: string) {
              if (name === "org.freedesktop.portal.FileChooser") {
                return {
                  OpenFile: (...args: unknown[]) =>
                    callPortal("FileChooser.OpenFile", args, new MockEmitter(), bus),
                  SaveFile: (...args: unknown[]) =>
                    callPortal("FileChooser.SaveFile", args, new MockEmitter(), bus),
                };
              }
              if (name === "org.freedesktop.portal.OpenURI") {
                return {
                  OpenFile: (...args: unknown[]) =>
                    callPortal("OpenURI.OpenFile", args, new MockEmitter(), bus),
                  OpenDirectory: (...args: unknown[]) =>
                    callPortal("OpenURI.OpenDirectory", args, new MockEmitter(), bus),
                };
              }
              throw new Error(`Unexpected interface ${name}`);
            },
          };
        }
        const request = requests.get(path);
        if (!request) {
          throw new Error(`Unexpected request path ${path}`);
        }
        return {
          getInterface(name: string) {
            if (name !== "org.freedesktop.portal.Request") {
              throw new Error(`Unexpected request interface ${name}`);
            }
            return request;
          },
        };
      },
    );
    return bus;
  });

  return {
    Variant,
    calls,
    failNextCall() {
      failNext = true;
    },
    failNextRequest() {
      failNextRequest = true;
    },
    failNextRequestWithError() {
      failNextRequestWithError = true;
    },
    suppressNextResponseOnce() {
      suppressNextResponse = true;
    },
    returnArrayHandleOnce() {
      returnArrayHandle = true;
    },
    returnMalformedHandleOnce() {
      returnMalformedHandle = true;
    },
    overrideNextStringVariant(signature: string, value: unknown) {
      nextStringVariantOverride = { signature, value };
    },
    queueResponse(uris: unknown, response = 0) {
      responses.push({ response, uris });
    },
    reset() {
      calls.length = 0;
      responses.length = 0;
      failNext = false;
      failNextRequest = false;
      failNextRequestWithError = false;
      suppressNextResponse = false;
      returnArrayHandle = false;
      returnMalformedHandle = false;
      nextStringVariantOverride = undefined;
      handleIndex = 0;
      requests.clear();
      sessionBus.mockClear();
    },
    sessionBus,
  };
});

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...actual,
    open: vi.fn<typeof actual.open>(async (...args: Parameters<typeof actual.open>) => {
      const handle = await actual.open(...args);
      const [path] = args;
      if (typeof path !== "string" || !fsMock.closeFailPaths.has(path)) {
        return handle;
      }
      return new Proxy(handle, {
        get(target, property, receiver) {
          if (property === "close") {
            return async () => {
              await target.close();
              throw new Error("portal file close failed");
            };
          }
          const value = Reflect.get(target, property, receiver);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
    }),
  };
});

vi.mock("node:child_process", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:child_process")>();
  type SpawnMock = (
    command: string,
    args?: readonly string[],
    options?: SpawnOptions,
  ) => ChildProcess;
  return {
    ...actual,
    spawn: vi.fn<SpawnMock>((command, args = [], options) => {
      if (command === "gdbus" && Array.isArray(args) && args[0] === "call") {
        if (childProcessMock.errorNextPortalCallSpawn) {
          childProcessMock.errorNextPortalCallSpawn = false;
          const child = new EventEmitter() as ChildProcess;
          setTimeout(() => {
            child.emit("error", new Error("Portal OpenURI child error"));
          }, 0);
          return child;
        }
        if (!childProcessMock.throwNextPortalCallSpawn) {
          return options ? actual.spawn(command, args, options) : actual.spawn(command, args);
        }
        childProcessMock.throwNextPortalCallSpawn = false;
        throw new Error("Portal OpenURI spawn failed synchronously");
      }
      return options ? actual.spawn(command, args, options) : actual.spawn(command, args);
    }),
  };
});

vi.mock("electron", () => ({
  shell: {
    showItemInFolder: electronMock.showItemInFolder,
    openPath: electronMock.openPath,
  },
  dialog: {
    showOpenDialog: electronMock.showOpenDialog,
    showSaveDialog: electronMock.showSaveDialog,
  },
}));

vi.mock("dbus-next", () => ({
  Variant: dbusMock.Variant,
  default: {
    sessionBus: dbusMock.sessionBus,
    Variant: dbusMock.Variant,
  },
  sessionBus: dbusMock.sessionBus,
}));

describe("platform integration helpers", () => {
  const originalPath = process.env.PATH;
  const originalPlatformLog = process.env.BUCKY_PLATFORM_LOG;
  const originalPortalTimeout = process.env.BUCKY_PORTAL_RESPONSE_TIMEOUT_MS;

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
    if (originalPortalTimeout === undefined) {
      delete process.env.BUCKY_PORTAL_RESPONSE_TIMEOUT_MS;
    } else {
      process.env.BUCKY_PORTAL_RESPONSE_TIMEOUT_MS = originalPortalTimeout;
    }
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
        gdbus: "#!/bin/sh\nexec /usr/bin/tail -f /dev/null\n",
        "xdg-open": "#!/bin/sh\nexit 0\n",
      },
      async () => {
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

  it("uses the desktop portal for directory and save pickers when FileChooser is available", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.queueResponse([pathToFileURL("/tmp/downloads").href]);
      dbusMock.queueResponse([pathToFileURL("/tmp/downloads/report.txt").href]);
      const { chooseDirectory, chooseSavePath } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");
      await expect(chooseSavePath("/tmp/report.txt")).resolves.toBe("/tmp/downloads/report.txt");

      expect(dbusMock.calls.map((call) => call.method)).toEqual([
        "FileChooser.OpenFile",
        "FileChooser.SaveFile",
      ]);
      const directoryOptions = portalCallOptions(0);
      expect(directoryOptions.modal).toMatchObject({ signature: "b", value: true });
      expect(directoryOptions.directory).toMatchObject({ signature: "b", value: true });
      expectPortalBytePath(directoryOptions.current_folder, "/tmp");
      const saveOptions = portalCallOptions(1);
      expect(saveOptions.modal).toMatchObject({ signature: "b", value: true });
      expectPortalBytePath(saveOptions.current_folder, "/tmp");
      expect(saveOptions.current_name).toMatchObject({
        signature: "s",
        value: "report.txt",
      });
      expect(electronMock.showOpenDialog).not.toHaveBeenCalled();
      expect(electronMock.showSaveDialog).not.toHaveBeenCalled();
    });
  });

  it("uses the desktop portal save picker without default path options", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.queueResponse([pathToFileURL("/tmp/downloads/report.txt").href]);
      const { chooseSavePath } = await import("./platform.js");

      await expect(chooseSavePath()).resolves.toBe("/tmp/downloads/report.txt");

      const saveOptions = portalCallOptions(0);
      expect(saveOptions.modal).toMatchObject({ signature: "b", value: true });
      expect(saveOptions.current_folder).toBeUndefined();
      expect(saveOptions.current_name).toBeUndefined();
      expect(electronMock.showSaveDialog).not.toHaveBeenCalled();
    });
  });

  it("accepts portal request handles wrapped in DBus tuples", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.returnArrayHandleOnce();
      dbusMock.queueResponse([pathToFileURL("/tmp/downloads").href]);
      const { chooseDirectory } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");

      expect(electronMock.showOpenDialog).not.toHaveBeenCalled();
    });
  });

  it("does not fall back to Electron when the portal picker is canceled", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.queueResponse([], 1);
      dbusMock.queueResponse([], 1);
      const { chooseDirectory, chooseSavePath } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBeUndefined();
      await expect(chooseSavePath("/tmp/report.txt")).resolves.toBeUndefined();

      expect(electronMock.showOpenDialog).not.toHaveBeenCalled();
      expect(electronMock.showSaveDialog).not.toHaveBeenCalled();
    });
  });

  it("falls back to Electron pickers when portal responses omit selected URIs", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.queueResponse([]);
      dbusMock.queueResponse([]);
      electronMock.showOpenDialog.mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/downloads"],
      });
      electronMock.showSaveDialog.mockResolvedValueOnce({
        canceled: false,
        filePath: "/tmp/downloads/report.txt",
      });
      const { chooseDirectory, chooseSavePath } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");
      await expect(chooseSavePath("/tmp/report.txt")).resolves.toBe("/tmp/downloads/report.txt");

      expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
        defaultPath: "/tmp",
        properties: ["openDirectory", "createDirectory"],
      });
      expect(electronMock.showSaveDialog).toHaveBeenCalledWith({ defaultPath: "/tmp/report.txt" });
    });
  });

  it("falls back to Electron pickers when portal responses contain malformed URIs", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.queueResponse(["not-a-file-uri"]);
      dbusMock.queueResponse(["https://example.test/report.txt"]);
      electronMock.showOpenDialog.mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/downloads"],
      });
      electronMock.showSaveDialog.mockResolvedValueOnce({
        canceled: false,
        filePath: "/tmp/downloads/report.txt",
      });
      const { chooseDirectory, chooseSavePath } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");
      await expect(chooseSavePath("/tmp/report.txt")).resolves.toBe("/tmp/downloads/report.txt");

      expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
        defaultPath: "/tmp",
        properties: ["openDirectory", "createDirectory"],
      });
      expect(electronMock.showSaveDialog).toHaveBeenCalledWith({ defaultPath: "/tmp/report.txt" });
    });
  });

  it("falls back to Electron pickers when portal URI results have malformed shapes", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.queueResponse("not-an-array");
      dbusMock.queueResponse([123]);
      electronMock.showOpenDialog.mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/downloads"],
      });
      electronMock.showSaveDialog.mockResolvedValueOnce({
        canceled: false,
        filePath: "/tmp/downloads/report.txt",
      });
      const { chooseDirectory, chooseSavePath } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");
      await expect(chooseSavePath("/tmp/report.txt")).resolves.toBe("/tmp/downloads/report.txt");

      expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
        defaultPath: "/tmp",
        properties: ["openDirectory", "createDirectory"],
      });
      expect(electronMock.showSaveDialog).toHaveBeenCalledWith({ defaultPath: "/tmp/report.txt" });
    });
  });

  it("falls back to Electron pickers when a portal picker request fails", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.failNextCall();
      electronMock.showOpenDialog.mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/downloads"],
      });
      const { chooseDirectory } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");

      expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
        defaultPath: "/tmp",
        properties: ["openDirectory", "createDirectory"],
      });
    });
  });

  it("falls back to Electron save pickers when a portal save request fails", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.failNextCall();
      electronMock.showSaveDialog.mockResolvedValueOnce({
        canceled: false,
        filePath: "/tmp/downloads/report.txt",
      });
      const { chooseSavePath } = await import("./platform.js");

      await expect(chooseSavePath("/tmp/report.txt")).resolves.toBe("/tmp/downloads/report.txt");

      expect(electronMock.showSaveDialog).toHaveBeenCalledWith({ defaultPath: "/tmp/report.txt" });
    });
  });

  it("falls back to Electron pickers when the portal request reports an error", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.failNextRequest();
      electronMock.showOpenDialog.mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/downloads"],
      });
      const { chooseDirectory } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");

      expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
        defaultPath: "/tmp",
        properties: ["openDirectory", "createDirectory"],
      });
    });
  });

  it("falls back to Electron pickers when the portal request reports an Error object", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.failNextRequestWithError();
      electronMock.showSaveDialog.mockResolvedValueOnce({
        canceled: false,
        filePath: "/tmp/downloads/report.txt",
      });
      const { chooseSavePath } = await import("./platform.js");

      await expect(chooseSavePath("/tmp/report.txt")).resolves.toBe("/tmp/downloads/report.txt");

      expect(electronMock.showSaveDialog).toHaveBeenCalledWith({ defaultPath: "/tmp/report.txt" });
    });
  });

  it("falls back to Electron pickers when the portal request times out", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      process.env.BUCKY_PORTAL_RESPONSE_TIMEOUT_MS = "1";
      dbusMock.suppressNextResponseOnce();
      electronMock.showOpenDialog.mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/downloads"],
      });
      const { chooseDirectory } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");
      expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
        defaultPath: "/tmp",
        properties: ["openDirectory", "createDirectory"],
      });
    });
  });

  it("falls back to Electron pickers when the portal returns a malformed request handle", async () => {
    await withCommandScripts({ gdbus: portalIntrospectionScript() }, async () => {
      dbusMock.returnMalformedHandleOnce();
      electronMock.showOpenDialog.mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/downloads"],
      });
      const { chooseDirectory } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");

      expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
        defaultPath: "/tmp",
        properties: ["openDirectory", "createDirectory"],
      });
    });
  });

  it("routes picker calls through Electron APIs", async () => {
    await withCommands([], async () => {
      electronMock.showOpenDialog.mockResolvedValueOnce({
        canceled: false,
        filePaths: ["/tmp/downloads"],
      });
      electronMock.showSaveDialog.mockResolvedValueOnce({
        canceled: false,
        filePath: "/tmp/downloads/report.txt",
      });
      const { chooseDirectory, chooseSavePath } = await import("./platform.js");

      await expect(chooseDirectory("/tmp")).resolves.toBe("/tmp/downloads");
      await expect(chooseSavePath("/tmp/report.txt")).resolves.toBe("/tmp/downloads/report.txt");
      expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
        defaultPath: "/tmp",
        properties: ["openDirectory", "createDirectory"],
      });
      expect(electronMock.showSaveDialog).toHaveBeenCalledWith({ defaultPath: "/tmp/report.txt" });
    });
  });

  it("chooses upload files and directories through Electron APIs", async () => {
    electronMock.showOpenDialog.mockResolvedValueOnce({
      canceled: false,
      filePaths: ["/tmp/upload.txt", "/tmp/upload-folder"],
    });
    const { chooseUploadPaths } = await import("./platform.js");

    await expect(chooseUploadPaths()).resolves.toEqual(["/tmp/upload.txt", "/tmp/upload-folder"]);
    expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
      properties: ["openFile", "openDirectory", "multiSelections"],
    });
  });

  it("returns an empty upload path list when the upload picker is canceled", async () => {
    electronMock.showOpenDialog.mockResolvedValueOnce({ canceled: true, filePaths: [] });
    const { chooseUploadPaths } = await import("./platform.js");

    await expect(chooseUploadPaths()).resolves.toEqual([]);
    expect(electronMock.showOpenDialog).toHaveBeenCalledWith({
      properties: ["openFile", "openDirectory", "multiSelections"],
    });
  });

  it("returns undefined when picker dialogs are canceled", async () => {
    await withCommands([], async () => {
      electronMock.showOpenDialog.mockResolvedValueOnce({ canceled: true, filePaths: [] });
      electronMock.showSaveDialog.mockResolvedValueOnce({ canceled: true });
      const { chooseDirectory, chooseSavePath } = await import("./platform.js");

      await expect(chooseDirectory()).resolves.toBeUndefined();
      await expect(chooseSavePath()).resolves.toBeUndefined();
    });
  });
});

function portalIntrospectionScript(): string {
  return [
    "#!/bin/sh",
    "printf '%s\\n' 'interface org.freedesktop.portal.FileChooser {' 'interface org.freedesktop.portal.OpenURI {'",
    "exit 0",
    "",
  ].join("\n");
}

function portalOpenUriScript(): string {
  return [
    "#!/bin/sh",
    'if [ "$1" = "introspect" ]; then',
    "  printf '%s\\n' 'interface org.freedesktop.portal.FileChooser {' 'interface org.freedesktop.portal.OpenURI {'",
    "  exit 0",
    "fi",
    "method=''",
    "previous=''",
    'for argument in "$@"; do',
    '  if [ "$previous" = "--method" ]; then method="$argument"; fi',
    '  previous="$argument"',
    "done",
    "bytes=$(/usr/bin/wc -c <&3 | /usr/bin/tr -d '[:space:]')",
    'printf \'%s bytes=%s args=%s\\n\' "$method" "$bytes" "$*" >> "$BUCKY_PLATFORM_LOG"',
    "printf '%s\\n' \"('/org/freedesktop/portal/desktop/request/test/1',)\"",
    "exit 0",
    "",
  ].join("\n");
}

function failingPortalOpenUriScript(): string {
  return [
    "#!/bin/sh",
    'if [ "$1" = "introspect" ]; then',
    "  printf '%s\\n' 'interface org.freedesktop.portal.FileChooser {' 'interface org.freedesktop.portal.OpenURI {'",
    "  exit 0",
    "fi",
    "exit 1",
    "",
  ].join("\n");
}

function disappearingPortalOpenUriScript(): string {
  return [
    "#!/bin/sh",
    'if [ "$1" = "introspect" ]; then',
    "  printf '%s\\n' 'interface org.freedesktop.portal.FileChooser {' 'interface org.freedesktop.portal.OpenURI {'",
    '  rm "$0"',
    "  exit 0",
    "fi",
    "exit 1",
    "",
  ].join("\n");
}

function portalCallOptions(index: number): Record<string, { signature: string; value: unknown }> {
  return dbusMock.calls[index]?.args[2] as Record<string, { signature: string; value: unknown }>;
}

function expectPortalBytePath(
  option: { signature: string; value: unknown } | undefined,
  path: string,
): void {
  expect(option).toMatchObject({ signature: "ay" });
  const value = option?.value;
  expect(Buffer.isBuffer(value)).toBe(true);
  expect((value as Buffer).toString("utf8")).toBe(`${path}\0`);
}

async function withCommands(commands: string[], callback: () => Promise<void>): Promise<void> {
  await withCommandScripts(
    Object.fromEntries(commands.map((command) => [command, "#!/bin/sh\nexit 0\n"])),
    async () => callback(),
  );
}

async function withCommandScripts(
  commands: Record<string, string>,
  callback: (root: string) => Promise<void>,
): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "bucky-platform-"));
  process.env.PATH = root;
  try {
    for (const [command, script] of Object.entries(commands)) {
      const executable = join(root, command);
      await writeFile(executable, script);
      await chmod(executable, 0o755);
    }
    await callback(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
