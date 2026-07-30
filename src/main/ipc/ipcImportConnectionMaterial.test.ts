/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { getIpcHandler, importersMock, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";
import { createImportConnectionIpcContext } from "./ipcImportConnectionsTestHarness.js";

describe("IPC imported connection material", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("rejects malformed imported secret material before touching stores", async () => {
    const { registerIpc } = await import("./ipc.js");
    const { context, configStore, secretStore } = createImportConnectionIpcContext();
    importersMock.loadImportMaterial.mockResolvedValue({
      candidate: {
        id: "aws:default",
        source: "aws",
        profileName: "default",
        displayName: "Imported",
        endpoint: "https://s3.example.test",
      },
      secret: { accessKeyId: "AKIA" },
    });

    registerIpc(context);
    const handler = getIpcHandler("import:connection");

    await expect(handler({}, "aws:default")).rejects.toThrow("no readable secret material");

    expect(configStore.upsertConnection).not.toHaveBeenCalled();
    expect(secretStore.saveSecret).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });

  it("imports connections with provider defaults when candidates omit connection hints", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Imported default",
      provider: "cloudflare-r2",
      endpoint: "https://<account-id>.r2.cloudflarestorage.com",
      region: "auto",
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
    const { context, configStore, secretStore } = createImportConnectionIpcContext({
      connections: [connection],
      upsertConnectionResult: connection,
    });
    const normalizedSecret = {
      accessKeyId: "AKIA",
      secretAccessKey: "secret",
      sessionExpiresAt: "2026-06-08T12:00:00.000Z",
    };
    importersMock.loadImportMaterial.mockResolvedValue({
      candidate: {
        id: "aws:default",
        source: "aws",
        profileName: "default",
        displayName: "Imported default",
        provider: "cloudflare-r2",
      },
      secret: {
        accessKeyId: " AKIA ",
        secretAccessKey: " secret ",
        sessionExpiresAt: " 2026-06-08T12:00:00.000Z ",
      },
    });

    registerIpc(context);
    const handler = getIpcHandler("import:connection");

    await handler({}, "aws:default");

    expect(configStore.upsertConnection).toHaveBeenCalledWith({
      displayName: "Imported default",
      provider: "cloudflare-r2",
      endpoint: "https://<account-id>.r2.cloudflarestorage.com",
      region: "auto",
      addressing: "path",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      acceptedTlsWarning: false,
      pinnedBuckets: [],
      secret: normalizedSecret,
    });
    expect(secretStore.saveSecret).toHaveBeenCalledWith(connection, normalizedSecret, {
      allowPlaintextFallback: false,
    });
    expect(context.broadcast).toHaveBeenCalled();
  });
});
