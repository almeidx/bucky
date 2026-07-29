/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import type { IpcContext } from "./ipc.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC connection plaintext HTTP warnings", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("requires HTTP warning acceptance when plaintext fallback secrets move to HTTP", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Object storage",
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
      secretStorage: "plaintext",
      plaintextSecret: {
        accessKeyId: "AKIA",
        secretAccessKey: 123,
        sessionToken: "token",
        disclosureAcceptedAt: "2026-06-06T00:00:00.000Z",
      },
      createdAt: "2026-06-06T00:00:00.000Z",
      updatedAt: "2026-06-06T00:00:00.000Z",
    };
    const updatedConnection = {
      ...connection,
      endpoint: "http://127.0.0.1:9000",
      acceptedHttpWarning: true,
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
        keyringAvailable: false,
        importAwsReadable: true,
        importRcloneReadable: true,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);
    const handler = getIpcHandler("connection:update");

    await expect(handler({}, { id: " conn ", endpoint: "http://127.0.0.1:9000" })).rejects.toThrow(
      "explicit acceptance",
    );
    expect(configStore.upsertConnection).not.toHaveBeenCalled();

    await handler(
      {},
      { id: " conn ", endpoint: "http://127.0.0.1:9000", acceptedHttpWarning: true },
    );

    expect(configStore.upsertConnection).toHaveBeenCalledWith({
      id: connection.id,
      endpoint: "http://127.0.0.1:9000",
      acceptedHttpWarning: true,
    });
    expect(context.broadcast).toHaveBeenCalled();
  });
});
