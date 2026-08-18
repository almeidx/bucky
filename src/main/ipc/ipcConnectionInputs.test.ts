/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLAINTEXT_CONSENT_REQUIRED_ERROR } from "../../shared/constants.js";
import { makeConnection, makeIpcConnectionInputHarness } from "./ipcConnectionInputsTestHarness.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC connection input registration", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("requires explicit HTTP warning acceptance for manually created connections with secrets", async () => {
    const { registerIpc } = await import("./ipc.js");
    const inputSecret = { accessKeyId: "AKIA", secretAccessKey: "secret" };
    const connection = makeConnection({
      displayName: "Local endpoint",
      endpoint: "http://127.0.0.1:9000",
      acceptedHttpWarning: true,
    });
    const { configStore, context, secretStore } = makeIpcConnectionInputHarness({
      connection,
      findConnection: vi.fn(),
    });
    const input = {
      displayName: "Local endpoint",
      provider: "custom",
      endpoint: "http://127.0.0.1:9000",
      region: "us-east-1",
      addressing: "path",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      acceptedTlsWarning: false,
      pinnedBuckets: [],
      secret: inputSecret,
    };

    registerIpc(context);
    const handler = getIpcHandler("connection:create");

    await expect(handler({}, input)).rejects.toThrow("explicit acceptance");
    expect(configStore.upsertConnection).not.toHaveBeenCalled();
    expect(secretStore.saveSecret).not.toHaveBeenCalled();

    await expect(handler({}, { ...input, acceptedHttpWarning: "true" })).rejects.toThrow(
      "explicit acceptance",
    );
    expect(configStore.upsertConnection).not.toHaveBeenCalled();
    expect(secretStore.saveSecret).not.toHaveBeenCalled();

    await handler({}, { ...input, acceptedHttpWarning: true });

    expect(configStore.upsertConnection).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: "http://127.0.0.1:9000", acceptedHttpWarning: true }),
    );
    expect(secretStore.saveSecret).toHaveBeenCalledWith(connection, inputSecret, {
      allowPlaintextFallback: false,
    });
    expect(context.broadcast).toHaveBeenCalled();
  });

  it("normalizes optional connection metadata updates before store writes", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = makeConnection({
      displayName: "Object storage",
      endpoint: "https://objects.example.test",
    });
    const { configStore, context, secretStore } = makeIpcConnectionInputHarness({ connection });

    registerIpc(context);
    const updateHandler = getIpcHandler("connection:update");

    await updateHandler(
      {},
      {
        id: " conn ",
        displayName: " Regional storage ",
        provider: "aws-s3",
        endpoint: " https://regional.example.test ",
        region: " eu-west-1 ",
        addressing: "virtual",
        skipTlsVerify: "true",
        acceptedHttpWarning: true,
        acceptedTlsWarning: "true",
      },
    );

    expect(configStore.upsertConnection).toHaveBeenCalledWith({
      id: connection.id,
      displayName: "Regional storage",
      provider: "aws-s3",
      endpoint: "https://regional.example.test",
      region: "eu-west-1",
      addressing: "virtual",
      skipTlsVerify: false,
      acceptedHttpWarning: true,
      acceptedTlsWarning: false,
    });
    expect(secretStore.saveSecret).not.toHaveBeenCalled();
    expect(context.broadcast).toHaveBeenCalled();
  });

  it("rolls back created metadata when saving secrets requires plaintext consent", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = makeConnection();
    const { configStore, context, secretStore } = makeIpcConnectionInputHarness({ connection });
    secretStore.saveSecret.mockRejectedValueOnce(new Error(PLAINTEXT_CONSENT_REQUIRED_ERROR));

    registerIpc(context);
    const handler = getIpcHandler("connection:create");
    const input = {
      displayName: "Object storage",
      provider: "custom",
      endpoint: "https://objects.example.test",
      region: "us-east-1",
      addressing: "path",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      pinnedBuckets: [],
      secret: { accessKeyId: "AKIA", secretAccessKey: "secret" },
    };

    await expect(handler({}, input)).rejects.toThrow(PLAINTEXT_CONSENT_REQUIRED_ERROR);

    expect(configStore.upsertConnection).toHaveBeenCalledWith(
      expect.objectContaining({ ...input, acceptPlaintextStorage: false }),
    );
    expect(secretStore.saveSecret).toHaveBeenCalledWith(connection, input.secret, {
      allowPlaintextFallback: false,
    });
    expect(configStore.removeConnection).toHaveBeenCalledWith(connection.id);
    expect(context.broadcast).not.toHaveBeenCalled();
  });

  it("surfaces cleanup failures without requesting an unsafe plaintext retry", async () => {
    const { registerIpc } = await import("./ipc.js");
    const connection = makeConnection();
    const { configStore, context, secretStore } = makeIpcConnectionInputHarness({ connection });
    secretStore.saveSecret.mockRejectedValueOnce(new Error(PLAINTEXT_CONSENT_REQUIRED_ERROR));
    configStore.removeConnection.mockRejectedValueOnce(new Error("Config file is locked."));

    registerIpc(context);
    const handler = getIpcHandler("connection:create");

    await expect(
      handler(
        {},
        {
          displayName: "Object storage",
          provider: "custom",
          endpoint: "https://objects.example.test",
          region: "us-east-1",
          addressing: "path",
          skipTlsVerify: false,
          acceptedHttpWarning: false,
          pinnedBuckets: [],
          secret: { accessKeyId: "AKIA", secretAccessKey: "secret" },
        },
      ),
    ).rejects.toThrow(
      "New connection cleanup failed after credential storage was rejected: Config file is locked.",
    );

    expect(configStore.removeConnection).toHaveBeenCalledWith(connection.id);
    expect(context.broadcast).not.toHaveBeenCalled();
  });
});
