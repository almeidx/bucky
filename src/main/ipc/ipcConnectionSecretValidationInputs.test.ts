/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import type { IpcContext } from "./ipc.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC connection secret validation inputs", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("rejects malformed connection secrets before touching stores", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Object storage",
      provider: "custom",
      endpoint: "https://objects.example.test",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "AKIA",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      pinnedBuckets: [],
      bucketRegions: {},
      status: "unverified",
      secretStorage: "plaintext",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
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
      upsertConnection: vi.fn(async () => connection),
    };
    const secretStore = { saveSecret: vi.fn(async () => undefined) };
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
      secretStore,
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
    const createHandler = getIpcHandler("connection:create");
    const updateHandler = getIpcHandler("connection:update");

    await expect(
      createHandler(
        {},
        {
          displayName: "Object storage",
          provider: "custom",
          endpoint: "https://objects.example.test",
          region: "us-east-1",
          addressing: "path",
          secret: "secret",
        },
      ),
    ).rejects.toThrow("credentials require");
    await expect(
      createHandler(
        {},
        {
          displayName: "Object storage",
          provider: "custom",
          endpoint: "https://objects.example.test",
          region: "us-east-1",
          addressing: "path",
          secret: { accessKeyId: "AKIA" },
        },
      ),
    ).rejects.toThrow("credentials require");
    await expect(
      updateHandler(
        {},
        {
          id: connection.id,
          secret: "secret",
        },
      ),
    ).rejects.toThrow("credentials require");
    await expect(
      updateHandler(
        {},
        {
          id: connection.id,
          secret: { accessKeyId: "AKIA" },
        },
      ),
    ).rejects.toThrow("credentials require");

    expect(configStore.findConnection).not.toHaveBeenCalled();
    expect(configStore.upsertConnection).not.toHaveBeenCalled();
    expect(secretStore.saveSecret).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });
});
