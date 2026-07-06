/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { getIpcHandler, importersMock, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";
import { createImportConnectionIpcContext } from "./ipcImportConnectionsTestHarness.js";

describe("IPC imported connection registration", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("requires explicit HTTP warning acceptance for imported connections with secrets", async () => {
    const { registerIpc } = await import("./ipc.js");
    const inputSecret = {
      accessKeyId: " AKIA ",
      secretAccessKey: " secret ",
      sessionToken: " token ",
      sessionExpiresAt: 123,
    };
    const normalizedSecret = {
      accessKeyId: "AKIA",
      secretAccessKey: "secret",
      sessionToken: "token",
    };
    const connection = {
      id: "conn" as ConnectionId,
      displayName: "Imported",
      provider: "custom",
      endpoint: "HTTP://127.0.0.1:9000",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "AKIA",
      skipTlsVerify: false,
      acceptedHttpWarning: true,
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
    importersMock.loadImportMaterial.mockResolvedValue({
      candidate: {
        id: "rclone:local",
        source: "rclone",
        profileName: "local",
        displayName: "Imported",
        endpoint: "HTTP://127.0.0.1:9000",
        requiresHttpWarning: false,
        hasSecret: true,
      },
      secret: inputSecret,
    });

    registerIpc(context);
    const handler = getIpcHandler("import:connection");

    await expect(handler({}, "rclone:local")).rejects.toThrow(
      "Import requires explicit acceptance",
    );
    expect(configStore.upsertConnection).not.toHaveBeenCalled();

    await expect(handler({}, "rclone:local", "true")).rejects.toThrow(
      "Import requires explicit acceptance",
    );
    expect(configStore.upsertConnection).not.toHaveBeenCalled();

    await handler({}, "rclone:local", true);

    expect(configStore.upsertConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "HTTP://127.0.0.1:9000",
        acceptedHttpWarning: true,
        secret: normalizedSecret,
      }),
    );
    expect(secretStore.saveSecret).toHaveBeenCalledWith(connection, normalizedSecret);
    expect(context.broadcast).toHaveBeenCalled();
  });

  it("normalizes import candidate IPC ids before loading material", async () => {
    const { registerIpc } = await import("./ipc.js");
    importersMock.loadImportMaterial.mockResolvedValueOnce(undefined);

    registerIpc(createImportConnectionIpcContext().context);
    const handler = getIpcHandler("import:connection");

    await expect(handler({}, " import-1 ")).rejects.toThrow("no readable secret material");

    expect(importersMock.loadImportMaterial).toHaveBeenCalledWith("import-1");
  });

  it("rejects malformed import candidate IPC ids before loading material", async () => {
    const { registerIpc } = await import("./ipc.js");
    const { context, configStore, secretStore } = createImportConnectionIpcContext();

    registerIpc(context);
    const handler = getIpcHandler("import:connection");

    await expect(handler({}, " ")).rejects.toThrow(
      "Import candidate id must be a non-empty string",
    );
    await expect(handler({}, 123)).rejects.toThrow(
      "Import candidate id must be a non-empty string",
    );

    expect(importersMock.loadImportMaterial).not.toHaveBeenCalled();
    expect(configStore.upsertConnection).not.toHaveBeenCalled();
    expect(secretStore.saveSecret).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });
});
