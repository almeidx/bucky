/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IpcContext } from "./ipc.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC connection validation inputs", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  it("rejects malformed connection metadata before touching stores", async () => {
    const { registerIpc } = await import("./ipc.js");
    const configStore = {
      findConnection: vi.fn(),
      upsertConnection: vi.fn(async () => undefined),
    };
    const secretStore = { saveSecret: vi.fn(async () => undefined) };
    const context = {
      configStore,
      secretStore,
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;
    const inputSecret = { accessKeyId: "AKIA", secretAccessKey: "secret" };
    const validCreateInput = {
      displayName: "Object storage",
      provider: "custom",
      endpoint: "https://objects.example.test",
      region: "us-east-1",
      addressing: "path",
      skipTlsVerify: false,
      acceptedHttpWarning: false,
      pinnedBuckets: [],
      secret: inputSecret,
    };

    registerIpc(context);
    const createHandler = getIpcHandler("connection:create");
    const updateHandler = getIpcHandler("connection:update");

    await expect(createHandler({}, undefined)).rejects.toThrow(
      "Connection input must be an object",
    );
    await expect(updateHandler({}, [])).rejects.toThrow("Connection input must be an object");
    await expect(updateHandler({}, { id: " " })).rejects.toThrow(
      "Connection update requires a string connection id",
    );
    await expect(createHandler({}, { ...validCreateInput, provider: "legacy" })).rejects.toThrow(
      "Connection provider is not supported",
    );
    await expect(createHandler({}, { ...validCreateInput, addressing: "website" })).rejects.toThrow(
      "Connection addressing mode is not supported",
    );
    await expect(createHandler({}, { ...validCreateInput, displayName: 42 })).rejects.toThrow(
      "Connection display name must be a string",
    );
    await expect(createHandler({}, { ...validCreateInput, displayName: " " })).rejects.toThrow(
      "Connection display name must not be empty",
    );
    await expect(createHandler({}, { ...validCreateInput, pinnedBuckets: "logs" })).rejects.toThrow(
      "Pinned buckets must be an array",
    );
    await expect(
      createHandler({}, { ...validCreateInput, pinnedBuckets: ["logs", 7] }),
    ).rejects.toThrow("Pinned bucket names must be non-empty strings");
    await expect(updateHandler({}, { id: "conn", endpoint: 42 })).rejects.toThrow(
      "Connection endpoint must be a string",
    );
    await expect(updateHandler({}, { id: "conn", endpoint: " " })).rejects.toThrow(
      "Connection endpoint must not be empty",
    );
    await expect(updateHandler({}, { id: "conn", pinnedBuckets: "logs" })).rejects.toThrow(
      "Pinned buckets must be an array",
    );
    await expect(updateHandler({}, { id: "conn", customCaBundlePath: 123 })).rejects.toThrow(
      "Custom CA bundle path must be a string",
    );

    expect(configStore.findConnection).not.toHaveBeenCalled();
    expect(configStore.upsertConnection).not.toHaveBeenCalled();
    expect(secretStore.saveSecret).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });
});
