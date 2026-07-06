/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IpcContext } from "./ipc.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC config preference input registration", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  const call = async (channel: string, ...args: unknown[]) => getIpcHandler(channel)({}, ...args);

  it("normalizes config preference IPC inputs before store calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      setDefaultDownloadDirectory: vi.fn(async () => undefined),
      setRowSoftCeiling: vi.fn(async () => undefined),
      setVerboseLogging: vi.fn(async (value: boolean) => value),
    };
    const context = {
      configStore,
      stateStore: {
        snapshot: {
          schemaVersion: 1,
          tabs: [],
          layout: {
            inspectorOpen: true,
            transferDrawerOpen: true,
            diagnosticsOpen: false,
          },
          recentReports: [],
        },
      },
      queue: { transfers: [] },
      logger: { diagnostics: [], setVerbose: vi.fn() },
      capabilities: vi.fn(async () => ({
        keyringAvailable: true,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);

    await call("config:set-download-preferences", "/tmp/downloads", true);
    await call("config:set-download-preferences", "", false);
    await call("config:set-download-preferences", undefined, false);
    await call("config:set-row-soft-ceiling", 500_000.8);
    await call("config:set-verbose-logging", false);

    expect(configStore.setDefaultDownloadDirectory).toHaveBeenNthCalledWith(
      1,
      "/tmp/downloads",
      true,
    );
    expect(configStore.setDefaultDownloadDirectory).toHaveBeenNthCalledWith(2, undefined, false);
    expect(configStore.setDefaultDownloadDirectory).toHaveBeenNthCalledWith(3, undefined, false);
    expect(configStore.setRowSoftCeiling).toHaveBeenCalledWith(500_000);
    expect(configStore.setVerboseLogging).toHaveBeenCalledWith(false);
    expect(context.logger.setVerbose).toHaveBeenCalledWith(false);
    expect(context.broadcast).toHaveBeenCalledTimes(5);
  });

  it("rejects malformed config preference IPC inputs before store calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const configStore = {
      setDefaultDownloadDirectory: vi.fn(async () => undefined),
      setRowSoftCeiling: vi.fn(async () => undefined),
      setVerboseLogging: vi.fn(async (value: boolean) => value),
    };
    const context = {
      configStore,
      logger: { diagnostics: [], setVerbose: vi.fn() },
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);

    await expect(call("config:set-download-preferences", 123, true)).rejects.toThrow(
      "Download directory must be a string",
    );
    await expect(call("config:set-download-preferences", "/tmp/downloads", "true")).rejects.toThrow(
      "Download always-ask preference must be a boolean",
    );
    await expect(call("config:set-row-soft-ceiling", 0)).rejects.toThrow(
      "Row soft ceiling must be a positive finite number",
    );
    await expect(call("config:set-verbose-logging", "true")).rejects.toThrow(
      "Verbose logging preference must be a boolean",
    );

    expect(configStore.setDefaultDownloadDirectory).not.toHaveBeenCalled();
    expect(configStore.setRowSoftCeiling).not.toHaveBeenCalled();
    expect(configStore.setVerboseLogging).not.toHaveBeenCalled();
    expect(context.logger.setVerbose).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });
});
