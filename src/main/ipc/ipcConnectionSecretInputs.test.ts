/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeConnectionSecretInputHarness } from "./ipcConnectionSecretInputsTestHarness.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC connection secret inputs", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("normalizes connection secrets before create and update store writes", async () => {
    const { registerIpc } = await import("./ipc.js");
    const {
      blankExpirySecret,
      configStore,
      connection,
      context,
      malformedExpirySecret,
      normalizedBlankExpirySecret,
      normalizedMalformedExpirySecret,
      normalizedSecret,
      rawSecret,
      secretStore,
    } = makeConnectionSecretInputHarness();

    registerIpc(context);
    const createHandler = getIpcHandler("connection:create");
    const updateHandler = getIpcHandler("connection:update");

    await createHandler(
      {},
      {
        displayName: " Object storage ",
        provider: "custom",
        endpoint: " https://objects.example.test ",
        region: " us-east-1 ",
        addressing: "path",
        customCaBundlePath: "/etc/ssl/custom-ca.pem",
        skipTlsVerify: "false",
        acceptedHttpWarning: "true",
        pinnedBuckets: [" logs ", "logs", "reports"],
        secret: rawSecret,
      },
    );
    await updateHandler(
      {},
      {
        id: connection.id,
        customCaBundlePath: " ",
        pinnedBuckets: [" media ", "media"],
        secret: rawSecret,
      },
    );
    await updateHandler(
      {},
      {
        id: connection.id,
        secret: blankExpirySecret,
      },
    );
    await updateHandler(
      {},
      {
        id: connection.id,
        secret: malformedExpirySecret,
      },
    );

    expect(configStore.upsertConnection).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        displayName: "Object storage",
        endpoint: "https://objects.example.test",
        region: "us-east-1",
        skipTlsVerify: false,
        acceptedHttpWarning: false,
        customCaBundlePath: "/etc/ssl/custom-ca.pem",
        pinnedBuckets: ["logs", "reports"],
        secret: normalizedSecret,
      }),
    );
    expect(configStore.upsertConnection).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        id: connection.id,
        customCaBundlePath: undefined,
        pinnedBuckets: ["media"],
        secret: normalizedSecret,
      }),
    );
    expect(configStore.upsertConnection).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        id: connection.id,
        secret: normalizedBlankExpirySecret,
      }),
    );
    expect(configStore.upsertConnection).toHaveBeenNthCalledWith(
      4,
      expect.objectContaining({
        id: connection.id,
        secret: normalizedMalformedExpirySecret,
      }),
    );
    expect(secretStore.saveSecret).toHaveBeenNthCalledWith(1, connection, normalizedSecret, {
      allowPlaintextFallback: false,
    });
    expect(secretStore.saveSecret).toHaveBeenNthCalledWith(2, connection, normalizedSecret, {
      allowPlaintextFallback: false,
    });
    expect(secretStore.saveSecret).toHaveBeenNthCalledWith(
      3,
      connection,
      normalizedBlankExpirySecret,
      { allowPlaintextFallback: false },
    );
    expect(secretStore.saveSecret).toHaveBeenNthCalledWith(
      4,
      connection,
      normalizedMalformedExpirySecret,
      { allowPlaintextFallback: false },
    );
  });
});
