/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppState, ConnectionId } from "../../shared/types.js";
import type { IpcContext } from "./ipc.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC connection plaintext snapshots", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("strips plaintext fallback secrets from renderer snapshots", async () => {
    const { registerIpc } = await import("./ipc.js");
    const state: AppState = {
      schemaVersion: 1,
      tabs: [],
      layout: {
        inspectorOpen: true,
        transferDrawerOpen: true,
        diagnosticsOpen: false,
      },
      recentReports: [],
    };
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
        connections: [
          {
            id: "conn_plaintext" as ConnectionId,
            displayName: "Plaintext fallback",
            provider: "custom",
            endpoint: "https://objects.example.test",
            region: "us-east-1",
            addressing: "path",
            maskedAccessKeyId: "AKIA...TEST",
            skipTlsVerify: false,
            acceptedHttpWarning: false,
            pinnedBuckets: [],
            bucketRegions: {},
            status: "unverified",
            secretStorage: "plaintext",
            safeStorageSecret: {
              version: 1,
              ciphertext: Buffer.from("encrypted-secret").toString("base64"),
            },
            plaintextSecret: {
              accessKeyId: "AKIA_SECRET",
              secretAccessKey: "raw-secret",
              sessionToken: "raw-token",
              disclosureAcceptedAt: "2026-06-06T00:00:00.000Z",
            },
            createdAt: "2026-06-06T00:00:00.000Z",
            updatedAt: "2026-06-06T00:00:00.000Z",
          },
        ],
      },
    };
    const context = {
      configStore,
      stateStore: { snapshot: state },
      queue: { transfers: [] },
      logger: { diagnostics: [] },
      capabilities: vi.fn(async () => ({
        keyringAvailable: false,
        importAwsReadable: false,
        importRcloneReadable: false,
        desktopIntegration: "electron-shell",
        warnings: [],
      })),
    } as unknown as IpcContext;

    registerIpc(context);
    const handler = getIpcHandler("snapshot");

    const result = await handler({});

    expect(result).toMatchObject({
      config: {
        connections: [
          expect.objectContaining({
            id: "conn_plaintext",
            secretStorage: "plaintext",
          }),
        ],
      },
    });
    expect(result).not.toHaveProperty("config.connections.0.plaintextSecret");
    expect(result).not.toHaveProperty("config.connections.0.safeStorageSecret");
    expect(JSON.stringify(result)).not.toContain(
      Buffer.from("encrypted-secret").toString("base64"),
    );
    expect(JSON.stringify(result)).not.toContain("raw-secret");
    expect(JSON.stringify(result)).not.toContain("raw-token");
  });
});
