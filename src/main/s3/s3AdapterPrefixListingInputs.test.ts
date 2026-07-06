import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId, ListPrefixInput } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter prefix listing inputs", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("normalizes prefix list identity before provider reads", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      CommonPrefixes: [{ Prefix: " folder/child/" }],
      Contents: [{ Key: " folder/object.txt", Size: 12 }],
      IsTruncated: false,
    });

    const result = await adapter.listPrefix({
      connectionId: " conn " as ConnectionId,
      bucket: " bucket ",
      prefix: " folder/",
      continuationToken: " token ",
    });

    expect(result).toEqual(
      expect.objectContaining({
        bucket: "bucket",
        prefix: " folder/",
        loadedCount: 2,
      }),
    );
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("ListObjectsV2Command");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Prefix: " folder/",
        ContinuationToken: "token",
      }),
    );
    expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId: "conn",
        bucket: "bucket",
        message: expect.stringContaining("bucket/"),
      }),
    );
  });

  it("rejects malformed prefix list identity before provider reads", async () => {
    const adapter = await createAdapter();

    await expect(adapter.listPrefix(null as unknown as ListPrefixInput)).rejects.toThrow(
      "Prefix list input must be an object.",
    );
    await expect(
      adapter.listPrefix({
        connectionId: " ",
        bucket: "bucket",
        prefix: "",
      } as ListPrefixInput),
    ).rejects.toThrow("Connection id must not be empty.");
    await expect(
      adapter.listPrefix({
        connectionId: "conn" as ConnectionId,
        bucket: [],
        prefix: "",
      } as unknown as ListPrefixInput),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      adapter.listPrefix({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: 123,
      } as unknown as ListPrefixInput),
    ).rejects.toThrow("Prefix must be a string.");
    await expect(
      adapter.listPrefix({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: "",
        continuationToken: " ",
      } as ListPrefixInput),
    ).rejects.toThrow("Continuation token must be a non-empty string.");
    await expect(
      adapter.listPrefix({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: "",
        continuationToken: 123,
      } as unknown as ListPrefixInput),
    ).rejects.toThrow("Continuation token must be a non-empty string.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });
});
