/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import type { IpcContext } from "./ipc.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC connection accepted HTTP warnings", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("allows partial non-credential updates on accepted HTTP connections", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Local endpoint",
      provider: "custom",
      endpoint: "http://127.0.0.1:9000",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "AKIA",
      skipTlsVerify: false,
      acceptedHttpWarning: true,
      pinnedBuckets: ["logs"],
      bucketRegions: {},
      status: "unverified",
      secretStorage: "keyring",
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
      secretStore: { saveSecret: vi.fn(async () => undefined) },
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

    await handler({}, { id: connection.id, pinnedBuckets: ["logs", "reports"] });

    expect(configStore.upsertConnection).toHaveBeenCalledWith({
      id: connection.id,
      pinnedBuckets: ["logs", "reports"],
    });
  });

  it("uses persisted HTTP warning acceptance when accepted connections rotate secrets", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Local endpoint",
      provider: "custom",
      endpoint: "http://127.0.0.1:9000",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "AKIA",
      skipTlsVerify: false,
      acceptedHttpWarning: true,
      pinnedBuckets: [],
      bucketRegions: {},
      status: "unverified",
      secretStorage: "keyring",
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
    };
    const rotatedSecret = { accessKeyId: "NEWKEY", secretAccessKey: "new-secret" };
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

    await expect(
      handler({}, { id: connection.id, acceptedHttpWarning: false, secret: rotatedSecret }),
    ).rejects.toThrow("explicit acceptance");
    expect(configStore.upsertConnection).not.toHaveBeenCalled();
    expect(secretStore.saveSecret).not.toHaveBeenCalled();

    await handler({}, { id: connection.id, secret: rotatedSecret });

    expect(configStore.upsertConnection).toHaveBeenCalledWith({
      id: connection.id,
      secret: rotatedSecret,
    });
    expect(secretStore.saveSecret).toHaveBeenCalledWith(connection, rotatedSecret, {
      allowPlaintextFallback: false,
    });
    expect(context.broadcast).toHaveBeenCalled();
  });
});
