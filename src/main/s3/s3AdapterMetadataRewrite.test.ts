/* oxlint-disable vitest/require-mock-type-parameters */
import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter metadata rewrite", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("rejects invalid metadata rewrite keys before SDK copy", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.rewriteMetadata({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "manifest.json",
        userMetadata: { "x-amz-meta-owner": "ops", Owner: "platform" },
      }),
    ).rejects.toThrow("User metadata keys are case-insensitive and must be unique");

    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("rejects archive metadata rewrites before constructing SDK clients", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.rewriteMetadata({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "archive.bin",
        storageClass: "DEEP_ARCHIVE",
        userMetadata: {},
      }),
    ).rejects.toThrow("restored first");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("rejects malformed metadata rewrite maps before SDK copy", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.rewriteMetadata({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "manifest.json",
        userMetadata: ["owner=ops"] as unknown as Record<string, string>,
      }),
    ).rejects.toThrow("User metadata must be an object.");
    await expect(
      adapter.rewriteMetadata({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "manifest.json",
        userMetadata: { owner: 123 as unknown as string },
      }),
    ).rejects.toThrow("User metadata values must be strings.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("rejects malformed metadata rewrite identity before SDK copy", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.rewriteMetadata({
        connectionId: " " as ConnectionId,
        bucket: "bucket",
        key: "manifest.json",
        userMetadata: {},
      }),
    ).rejects.toThrow("Connection id must not be empty.");
    await expect(
      adapter.rewriteMetadata({
        connectionId: "conn" as ConnectionId,
        bucket: [] as unknown as string,
        key: "manifest.json",
        userMetadata: {},
      }),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      adapter.rewriteMetadata({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "",
        userMetadata: {},
      }),
    ).rejects.toThrow("Object key must not be empty.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });
});
