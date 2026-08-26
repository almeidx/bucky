import { dbusMock } from "./platformTestHarnessDbus.js";
import type { ChildProcess, SpawnOptions } from "node:child_process";
import { EventEmitter } from "node:events";
import { expect, vi } from "vitest";

const electronMock = vi.hoisted(() => ({
  showItemInFolder: vi.fn<(path: string) => void>(),
  openPath: vi.fn<(path: string) => Promise<string>>(async () => ""),
  showOpenDialog:
    vi.fn<(options: unknown) => Promise<{ canceled: boolean; filePaths: string[] }>>(),
  showSaveDialog: vi.fn<(options: unknown) => Promise<{ canceled: boolean; filePath?: string }>>(),
}));

const fsMock = vi.hoisted(() => ({
  closeFailPaths: new Set<string>(),
  directoryPaths: new Set<string>(),
  lstatFailPaths: new Set<string>(),
  statFailPaths: new Set<string>(),
  stat: vi.fn<(path: unknown) => Promise<{ isDirectory(): boolean }>>(),
}));

fsMock.stat.mockImplementation(async (path) => {
  if (fsMock.statFailPaths.has(String(path))) {
    throw new Error("filesystem inspection failed");
  }
  return {
    isDirectory: () => fsMock.directoryPaths.has(String(path)),
  };
});

const childProcessMock = vi.hoisted(() => ({
  errorNextPortalCallSpawn: false,
  throwNextPortalCallSpawn: false,
}));

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...actual,
    lstat: vi.fn<(path: Parameters<typeof actual.lstat>[0]) => ReturnType<typeof actual.lstat>>(
      async (path) => {
        if (fsMock.lstatFailPaths.has(String(path))) {
          throw Object.assign(new Error("filesystem inspection denied"), { code: "EACCES" });
        }
        return actual.lstat(path);
      },
    ) as typeof actual.lstat,
    stat: fsMock.stat as unknown as typeof actual.stat,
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
          queueMicrotask(() => {
            child.emit("error", new Error("Portal OpenURI child error"));
          });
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

vi.mock("./platformCommands.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./platformCommands.js")>();
  return {
    ...actual,
    runCommandOutput: vi.fn<typeof actual.runCommandOutput>((command, args, timeoutMs) =>
      actual.runCommandOutput(command, args, timeoutMs ?? 5000),
    ),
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

export { childProcessMock, electronMock, fsMock };

vi.mock("dbus-next", () => ({
  Variant: dbusMock.Variant,
  default: {
    sessionBus: dbusMock.sessionBus,
    Variant: dbusMock.Variant,
  },
  sessionBus: dbusMock.sessionBus,
}));

export {
  disappearingPortalOpenUriScript,
  failingPortalOpenUriScript,
  portalIntrospectionScript,
  portalOpenUriScript,
  withCommands,
  withCommandScripts,
} from "./platformTestHarnessCommands.js";

export function portalCallOptions(
  index: number,
): Record<string, { signature: string; value: unknown }> {
  return dbusMock.calls[index]?.args[2] as Record<string, { signature: string; value: unknown }>;
}

export function expectPortalBytePath(
  option: { signature: string; value: unknown } | undefined,
  path: string,
): void {
  expect(option).toMatchObject({ signature: "ay" });
  const value = option?.value;
  expect(Buffer.isBuffer(value)).toBe(true);
  expect((value as Buffer).toString("utf8")).toBe(`${path}\0`);
}
