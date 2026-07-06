/* oxlint-disable vitest/require-mock-type-parameters */
import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("normalizes copy identity before SDK copy", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValue({});

    await adapter.copyObject({
      connectionId: " conn " as ConnectionId,
      sourceBucket: " source ",
      sourceKey: " folder/source.txt ",
      destinationBucket: " dest ",
      destinationKey: " folder/copy.txt ",
    });

    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("CopyObjectCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "dest",
        Key: " folder/copy.txt ",
        CopySource: "source/%20folder/source.txt%20",
      }),
    );
  });

  it("rejects malformed copy identity before SDK copy", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.copyObject({
        connectionId: " " as ConnectionId,
        sourceBucket: "source",
        sourceKey: "source.txt",
        destinationBucket: "dest",
        destinationKey: "copy.txt",
      }),
    ).rejects.toThrow("Connection id must not be empty.");
    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: [] as unknown as string,
        sourceKey: "source.txt",
        destinationBucket: "dest",
        destinationKey: "copy.txt",
      }),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "source",
        sourceKey: "",
        destinationBucket: "dest",
        destinationKey: "copy.txt",
      }),
    ).rejects.toThrow("Object key must not be empty.");
    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "source",
        sourceKey: "source.txt",
        destinationBucket: null as unknown as string,
        destinationKey: "copy.txt",
      }),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "source",
        sourceKey: "source.txt",
        destinationBucket: "dest",
        destinationKey: "",
      }),
    ).rejects.toThrow("Object key must not be empty.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("passes abort signals through write operation SDK calls", async () => {
    const adapter = await createAdapter();
    const controller = new AbortController();
    awsMock.send.mockResolvedValue({});

    await adapter.deleteObjects("conn" as ConnectionId, "bucket", ["a.txt"], {
      abortSignal: controller.signal,
    });
    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "a.txt",
      destinationBucket: "bucket",
      destinationKey: "b.txt",
      abortSignal: controller.signal,
    });
    await adapter.rewriteMetadata({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "b.txt",
      userMetadata: {},
      abortSignal: controller.signal,
    });

    expect(awsMock.send.mock.calls[0]?.[1]).toEqual({ abortSignal: controller.signal });
    expect(awsMock.send.mock.calls[1]?.[1]).toEqual({ abortSignal: controller.signal });
    expect(awsMock.send.mock.calls[2]?.[1]).toEqual({ abortSignal: controller.signal });
  });

  it("rejects provider requests before client construction when the connection is missing", async () => {
    const adapter = await createAdapter();
    adapter.configStoreMock.findConnection.mockReturnValue(
      undefined as unknown as ConnectionMetadata,
    );

    await expect(adapter.listBuckets("missing" as ConnectionId)).rejects.toThrow(
      "Connection not found.",
    );

    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });
});
