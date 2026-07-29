/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import type { IpcContext } from "./ipc.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC connection metadata-only HTTP warnings", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("allows metadata-only keyring connections to move to HTTP without warning acceptance", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Metadata-only endpoint",
      provider: "custom",
      endpoint: "https://objects.example.test",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      pinnedBuckets: [],
      bucketRegions: {},
      status: "unverified",
      secretStorage: "keyring",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
    };
    const updatedConnection = {
      ...connection,
      endpoint: "http://127.0.0.1:9000",
    };
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [updatedConnection],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      findConnection: vi.fn(() => connection),
      upsertConnection: vi.fn(async () => updatedConnection),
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
      s3: { invalidateClientCache: vi.fn() },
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
    const handler = getIpcHandler("connection:update");

    await handler({}, { id: " conn ", endpoint: "http://127.0.0.1:9000" });

    expect(configStore.findConnection).toHaveBeenCalledWith(connection.id);
    expect(configStore.upsertConnection).toHaveBeenCalledWith({
      id: connection.id,
      endpoint: "http://127.0.0.1:9000",
    });
    expect(secretStore.saveSecret).not.toHaveBeenCalled();
    expect(context.broadcast).toHaveBeenCalled();
  });
});
