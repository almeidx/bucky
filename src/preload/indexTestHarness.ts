/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { BuckyApi } from "./api.js";
import type { IpcEvents } from "../shared/types.js";

const mocks = vi.hoisted(() => {
  const exposed = new Map<string, unknown>();
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  return {
    electronMock: {
      exposed,
      listeners,
      contextBridge: {
        exposeInMainWorld: vi.fn((name: string, api: unknown) => {
          exposed.set(name, api);
        }),
      },
      ipcRenderer: {
        invoke: vi.fn(
          async (channel: string, ...args: unknown[]): Promise<unknown> => ({
            channel,
            args,
          }),
        ),
        on: vi.fn((channel: string, listener: (...args: unknown[]) => void) => {
          const channelListeners = listeners.get(channel) ?? new Set();
          channelListeners.add(listener);
          listeners.set(channel, channelListeners);
        }),
        off: vi.fn((channel: string, listener: (...args: unknown[]) => void) => {
          listeners.get(channel)?.delete(listener);
        }),
        once: vi.fn((channel: string, listener: (...args: unknown[]) => void) => {
          const wrappedListener = (...args: unknown[]): void => {
            listeners.get(channel)?.delete(wrappedListener);
            listener(...args);
          };
          const channelListeners = listeners.get(channel) ?? new Set();
          channelListeners.add(wrappedListener);
          listeners.set(channel, channelListeners);
        }),
        send: vi.fn((_channel: string, ..._args: unknown[]): void => undefined),
      },
      webUtils: {
        getPathForFile: vi.fn((file: File) => `/tmp/uploads/${file.name}`),
      },
    },
    e2eMock: {
      createE2eMockApi: vi.fn((_snapshotReady?: Promise<void>) => ({})),
    },
  };
});

export const electronMock = mocks.electronMock;
export const e2eMock = mocks.e2eMock;

const originalE2eMock = process.env.BUCKY_E2E_MOCK;
const originalE2eHoldBoot = process.env.BUCKY_E2E_HOLD_BOOT;
const originalNodeEnv = process.env.NODE_ENV;

vi.mock("electron", () => ({
  contextBridge: electronMock.contextBridge,
  ipcRenderer: electronMock.ipcRenderer,
  webUtils: electronMock.webUtils,
}));

vi.mock("./e2eMock.js", () => ({
  createE2eMockApi: e2eMock.createE2eMockApi,
}));

export function resetPreloadTestHarness(): void {
  vi.resetModules();
  electronMock.exposed.clear();
  electronMock.listeners.clear();
  electronMock.contextBridge.exposeInMainWorld.mockClear();
  electronMock.ipcRenderer.invoke.mockClear();
  electronMock.ipcRenderer.on.mockClear();
  electronMock.ipcRenderer.off.mockClear();
  electronMock.ipcRenderer.once.mockClear();
  electronMock.ipcRenderer.send.mockClear();
  electronMock.webUtils.getPathForFile.mockClear();
  e2eMock.createE2eMockApi.mockClear();
  process.env.BUCKY_E2E_MOCK = "";
  process.env.BUCKY_E2E_HOLD_BOOT = "";
  process.env.NODE_ENV = "test";
}

export function restorePreloadTestEnvironment(): void {
  restoreEnv("BUCKY_E2E_MOCK", originalE2eMock);
  restoreEnv("BUCKY_E2E_HOLD_BOOT", originalE2eHoldBoot);
  restoreEnv("NODE_ENV", originalNodeEnv);
}

function restoreEnv(name: string, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

export async function loadPreloadApi(): Promise<BuckyApi> {
  await import("./index.js");
  const api = electronMock.exposed.get("bucky");
  if (!api) {
    throw new Error("Preload did not expose window.bucky.");
  }
  return api as BuckyApi;
}

export function makeFileEntry(name: string, fullPath: string | undefined, file: File): unknown {
  return {
    fullPath,
    isDirectory: false,
    isFile: true,
    name,
    file: vi.fn((success: (entryFile: File) => void) => success(file)),
  };
}

export function makeFailingFileEntry(name: string, fullPath: string | undefined): unknown {
  return {
    fullPath,
    isDirectory: false,
    isFile: true,
    name,
    file: vi.fn((_success: (entryFile: File) => void, failure?: (error: unknown) => void) => {
      failure?.(new Error("entry file unavailable"));
    }),
  };
}

export function makeDirectoryEntry(
  name: string,
  fullPath: string | undefined,
  batches: unknown[][],
): unknown {
  return {
    fullPath,
    isDirectory: true,
    isFile: false,
    name,
    createReader: () => {
      let index = 0;
      return {
        readEntries: vi.fn((success: (entries: unknown[]) => void) => {
          success(batches[index] ?? []);
          index += 1;
        }),
      };
    },
  };
}

export function makeFailingDirectoryEntry(name: string, fullPath: string | undefined): unknown {
  return {
    fullPath,
    isDirectory: true,
    isFile: false,
    name,
    createReader: () => ({
      readEntries: vi.fn(
        (_success: (entries: unknown[]) => void, failure?: (error: unknown) => void) => {
          failure?.(new Error("directory unavailable"));
        },
      ),
    }),
  };
}

export async function emitPreloadEvent<TName extends keyof IpcEvents>(
  channel: TName,
  payload: IpcEvents[TName] | unknown,
): Promise<void> {
  for (const listener of electronMock.listeners.get(channel) ?? []) {
    listener({}, payload);
  }
  await Promise.resolve();
}

export function deferred<T>(): {
  promise: Promise<T>;
  resolve(value: T): void;
} {
  let resolve: ((value: T) => void) | undefined;
  const promise = new Promise<T>((innerResolve) => {
    resolve = innerResolve;
  });
  return {
    promise,
    resolve: (value) => resolve?.(value),
  };
}

export async function nextTick(): Promise<void> {
  await new Promise<void>((resolve) => setImmediate(resolve));
}
