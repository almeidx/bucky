/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import type { IpcContext } from "./ipc.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC connection selection registration", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  const call = async (channel: string, ...args: unknown[]) => getIpcHandler(channel)({}, ...args);

  it("normalizes connection selection IPC ids before store or adapter calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Generic",
      provider: "custom",
      endpoint: "https://s3.example.test",
      region: "us-east-1",
      addressing: "path",
      pinnedBuckets: [],
    };
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [connection],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      findConnection: vi.fn(() => connection),
      removeConnection: vi.fn(async () => undefined),
    };
    const stateStore = {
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
    };
    const secretStore = {
      deleteSecret: vi.fn(async () => undefined),
    };
    const s3 = {
      invalidateClientCache: vi.fn(),
      testConnection: vi.fn(async () => ({
        ok: true,
        checkedAt: "2026-06-06T00:00:00.000Z",
        message: "Connected.",
      })),
      listBuckets: vi.fn(async () => []),
    };
    const context = {
      configStore,
      stateStore,
      secretStore,
      s3,
      queue: { transfers: [] },
      logger: { diagnostics: [] },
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

    await call("connection:test", " conn ");
    await call("bucket:list", " conn ");
    await call("connection:remove", " conn ");

    expect(s3.testConnection).toHaveBeenCalledWith("conn");
    expect(s3.listBuckets).toHaveBeenCalledWith("conn");
    expect(configStore.findConnection).toHaveBeenCalledWith("conn");
    expect(secretStore.deleteSecret).toHaveBeenCalledWith(connection);
    expect(configStore.removeConnection).toHaveBeenCalledWith("conn");
    expect(configStore.removeConnection.mock.invocationCallOrder[0]).toBeLessThan(
      secretStore.deleteSecret.mock.invocationCallOrder[0]!,
    );
    expect(context.broadcast).toHaveBeenCalledTimes(2);
  });

  it("does not delete legacy credential material when config removal fails", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = { id: "conn" as ConnectionId };
    const configStore = {
      findConnection: vi.fn(() => connection),
      removeConnection: vi.fn(async () => {
        throw new Error("disk full");
      }),
    };
    const secretStore = {
      deleteSecret: vi.fn(async () => undefined),
    };
    const context = {
      configStore,
      secretStore,
      s3: { invalidateClientCache: vi.fn() },
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);

    await expect(call("connection:remove", "conn")).rejects.toThrow("disk full");
    expect(secretStore.deleteSecret).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });

  it("rejects malformed connection selection IPC ids before store or adapter calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const configStore = {
      findConnection: vi.fn(),
      removeConnection: vi.fn(async () => undefined),
    };
    const secretStore = {
      deleteSecret: vi.fn(async () => undefined),
    };
    const s3 = {
      invalidateClientCache: vi.fn(),
      testConnection: vi.fn(async () => ({ ok: true })),
      listBuckets: vi.fn(async () => []),
    };
    const context = {
      configStore,
      secretStore,
      s3,
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);

    await expect(call("connection:test", " ")).rejects.toThrow("Connection id must not be empty");
    await expect(call("bucket:list", 123)).rejects.toThrow("Connection id must be a string");
    await expect(call("connection:remove", {})).rejects.toThrow("Connection id must be a string");

    expect(s3.testConnection).not.toHaveBeenCalled();
    expect(s3.listBuckets).not.toHaveBeenCalled();
    expect(configStore.findConnection).not.toHaveBeenCalled();
    expect(configStore.removeConnection).not.toHaveBeenCalled();
    expect(secretStore.deleteSecret).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });
});
