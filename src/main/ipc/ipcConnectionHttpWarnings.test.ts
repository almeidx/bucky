/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConnectionId, CreateConnectionInput } from "../../shared/types.js";
import type { IpcContext } from "./ipc.js";
import {
  assertAcceptedTlsWarningForCreate,
  assertAcceptedTlsWarningForUpdate,
  requiresTlsCredentialWarning,
} from "./ipcConnectionHttpWarnings.js";
import { makeConnection, makeIpcConnectionInputHarness } from "./ipcConnectionInputsTestHarness.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC connection HTTP warning registration", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("rejects updates for missing connections before persisting", async () => {
    const { registerIpc } = await import("./ipc.js");
    const configStore = {
      snapshot: {
        schemaVersion: 1,
        connections: [],
        rowSoftCeiling: 250_000,
        alwaysAskDownloadDirectory: false,
        verboseLogging: false,
      },
      findConnection: vi.fn(() => undefined),
      upsertConnection: vi.fn(async () => undefined),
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
    const updateHandler = getIpcHandler("connection:update");

    await expect(
      updateHandler({}, { id: "missing", endpoint: "http://127.0.0.1:9000" }),
    ).rejects.toThrow("Connection not found.");

    expect(configStore.findConnection).toHaveBeenCalledWith("missing");
    expect(configStore.upsertConnection).not.toHaveBeenCalled();
    expect(secretStore.saveSecret).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });

  it("requires explicit HTTP warning acceptance when updates move stored secrets to HTTP", async () => {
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
      acceptedTlsWarning: false,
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

    await expect(handler({}, { id: " conn ", endpoint: "http://127.0.0.1:9000" })).rejects.toThrow(
      "explicit acceptance",
    );
    expect(configStore.findConnection).toHaveBeenCalledWith(connection.id);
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

describe("IPC connection TLS warning assertions", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("requires explicit TLS warning acceptance for credentialed create inputs", () => {
    const input = createTlsInput();

    expect(() => assertAcceptedTlsWarningForCreate(input)).toThrow(
      "explicit acceptance of the disabled TLS verification warning",
    );
    expect(() =>
      assertAcceptedTlsWarningForCreate({ ...input, acceptedTlsWarning: true }),
    ).not.toThrow();
  });

  it("allows create inputs when TLS verification remains enabled or secrets are absent", () => {
    expect(() =>
      assertAcceptedTlsWarningForCreate(createTlsInput({ skipTlsVerify: false })),
    ).not.toThrow();
    expect(() =>
      assertAcceptedTlsWarningForCreate(
        createTlsInput({ secret: { accessKeyId: "", secretAccessKey: "" } }),
      ),
    ).not.toThrow();
    expect(requiresTlsCredentialWarning(true, true)).toBe(true);
    expect(requiresTlsCredentialWarning(true, false)).toBe(false);
    expect(requiresTlsCredentialWarning(false, true)).toBe(false);
  });

  it("gates relevant updates without blocking unrelated metadata changes", () => {
    const connection = makeConnection({ acceptedTlsWarning: false, skipTlsVerify: false });
    const skipTlsConnection = makeConnection({
      acceptedTlsWarning: false,
      skipTlsVerify: true,
    });

    expect(() =>
      assertAcceptedTlsWarningForUpdate({ id: connection.id, skipTlsVerify: true }, connection),
    ).toThrow("explicit acceptance of the disabled TLS verification warning");
    expect(() =>
      assertAcceptedTlsWarningForUpdate(
        {
          id: skipTlsConnection.id,
          secret: { accessKeyId: "ROTATED", secretAccessKey: "rotated-secret" },
        },
        skipTlsConnection,
      ),
    ).toThrow("explicit acceptance of the disabled TLS verification warning");
    expect(() =>
      assertAcceptedTlsWarningForUpdate(
        { id: skipTlsConnection.id, displayName: "Renamed connection" },
        skipTlsConnection,
      ),
    ).not.toThrow();
    expect(() =>
      assertAcceptedTlsWarningForUpdate(
        { id: connection.id, skipTlsVerify: true, acceptedTlsWarning: true },
        connection,
      ),
    ).not.toThrow();
  });

  it("rejects credentialed create handlers before persistence until acceptance is explicit", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = makeConnection({ acceptedTlsWarning: true, skipTlsVerify: true });
    const { configStore, context, secretStore } = makeIpcConnectionInputHarness({
      connection,
      findConnection: vi.fn(),
    });
    const input = createTlsInput();

    registerIpc(context);
    const handler = getIpcHandler("connection:create");

    await expect(handler({}, input)).rejects.toThrow(
      "explicit acceptance of the disabled TLS verification warning",
    );
    expect(configStore.upsertConnection).not.toHaveBeenCalled();
    expect(secretStore.saveSecret).not.toHaveBeenCalled();

    await handler({}, { ...input, acceptedTlsWarning: true });

    expect(configStore.upsertConnection).toHaveBeenCalledWith(
      expect.objectContaining({ skipTlsVerify: true, acceptedTlsWarning: true }),
    );
    expect(secretStore.saveSecret).toHaveBeenCalledWith(connection, input.secret, {
      allowPlaintextFallback: false,
    });
  });

  it("rejects skip-TLS updates before persistence and secret storage", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = makeConnection({ acceptedTlsWarning: false, skipTlsVerify: false });
    const { configStore, context, secretStore } = makeIpcConnectionInputHarness({ connection });

    registerIpc(context);
    const handler = getIpcHandler("connection:update");

    await expect(handler({}, { id: connection.id, skipTlsVerify: true })).rejects.toThrow(
      "explicit acceptance of the disabled TLS verification warning",
    );
    expect(configStore.upsertConnection).not.toHaveBeenCalled();
    expect(secretStore.saveSecret).not.toHaveBeenCalled();
  });
});

function createTlsInput(overrides: Partial<CreateConnectionInput> = {}): CreateConnectionInput {
  return {
    displayName: "TLS-disabled endpoint",
    provider: "custom",
    endpoint: "https://objects.example.test",
    region: "us-east-1",
    addressing: "path",
    skipTlsVerify: true,
    acceptedHttpWarning: false,
    acceptedTlsWarning: false,
    pinnedBuckets: [],
    secret: { accessKeyId: "AKIA", secretAccessKey: "secret" },
    ...overrides,
  };
}
