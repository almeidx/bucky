import { Readable } from "node:stream";
import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter copy tag fallback", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("retries copy without tag preservation when a custom endpoint rejects tag-copy headers", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    const unsupported = Object.assign(new Error("x-amz-tagging-directive is not supported"), {
      Code: "NotImplemented",
    });
    awsMock.send.mockRejectedValueOnce(unsupported).mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "api/meta.json",
      destinationBucket: "bucket",
      destinationKey: "api/meta2.json",
    });

    expect(awsMock.send).toHaveBeenCalledTimes(2);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ TaggingDirective: "COPY" }),
    );
    expect(awsMock.send.mock.calls[1]?.[0]?.constructor.name).toBe("CopyObjectCommand");
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: "api/meta2.json",
        CopySource: "bucket/api/meta.json",
        MetadataDirective: "COPY",
      }),
    );
    expect(awsMock.send.mock.calls[1]?.[0]?.input).not.toHaveProperty("TaggingDirective");
  });

  it("falls back to client-side copy when a custom endpoint still rejects headerless tag-copy", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    const body = Readable.from(["hello"]);
    const unsupported = Object.assign(new Error("x-amz-tagging-directive is not supported"), {
      Code: "NotImplemented",
    });
    const unsupportedHeaderlessCopy = Object.assign(new Error("CopyObject is not implemented"), {
      Code: "NotImplemented",
    });
    awsMock.send
      .mockRejectedValueOnce(unsupported)
      .mockRejectedValueOnce(unsupportedHeaderlessCopy)
      .mockResolvedValueOnce({
        Body: body,
        ContentLength: 5,
        ContentType: "text/plain",
        Metadata: { env: "test" },
      })
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "source",
      sourceKey: "api/meta.txt",
      destinationBucket: "dest",
      destinationKey: "api/meta2.txt",
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "CopyObjectCommand",
      "CopyObjectCommand",
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ TaggingDirective: "COPY" }),
    );
    expect(awsMock.send.mock.calls[1]?.[0]?.input).not.toHaveProperty("TaggingDirective");
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual({
      Bucket: "source",
      Key: "api/meta.txt",
    });
    expect(awsMock.send.mock.calls[3]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "dest",
        Key: "api/meta2.txt",
        Body: body,
        ContentLength: 5,
        ContentType: "text/plain",
        Metadata: { env: "test" },
      }),
    );
  });

  it("falls back to client-side copy when the tag-copy retry returns generic unsupported copy", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    const body = Readable.from(["{}"]);
    const unsupportedTagCopy = Object.assign(
      new Error("x-amz-tagging-directive is not supported"),
      { Code: "NotImplemented" },
    );
    const unsupportedCopy = Object.assign(new Error("CopyObject is not implemented"), {
      Code: "NotImplemented",
    });
    awsMock.send
      .mockRejectedValueOnce(unsupportedTagCopy)
      .mockRejectedValueOnce(unsupportedCopy)
      .mockResolvedValueOnce({
        Body: body,
        ContentLength: 2,
        ContentType: "application/json",
        Metadata: { owner: "ops" },
      })
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "api/meta.json",
      destinationBucket: "bucket",
      destinationKey: "api/meta2.json",
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "CopyObjectCommand",
      "CopyObjectCommand",
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta.json",
    });
    expect(awsMock.send.mock.calls[3]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: "api/meta2.json",
        Body: body,
        ContentLength: 2,
        ContentType: "application/json",
        Metadata: { owner: "ops" },
      }),
    );
  });
});
