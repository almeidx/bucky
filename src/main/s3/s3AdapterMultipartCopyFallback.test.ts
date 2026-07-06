import { Readable } from "node:stream";
import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter multipart copy fallback", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("falls back to client-side copy when multipart part copy is unsupported", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
      undefined,
      { multipartCopyThresholdBytes: 1 },
    );
    const body = Readable.from(["{}"]);
    const unsupportedPartCopy = Object.assign(new Error("UploadPartCopy is not implemented"), {
      Code: "NotImplemented",
    });
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "application/json",
        Metadata: { owner: "ops" },
      })
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockRejectedValueOnce(unsupportedPartCopy)
      .mockResolvedValueOnce({})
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
      size: 2,
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
      "UploadPartCopyCommand",
      "AbortMultipartUploadCommand",
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[5]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta.json",
    });
    expect(awsMock.send.mock.calls[6]?.[0]?.input).toEqual(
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

  it("does not fall back to client-side copy for unrelated multipart copy failures", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
      undefined,
      { multipartCopyThresholdBytes: 1 },
    );
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "application/json",
        Metadata: { owner: "ops" },
      })
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockRejectedValueOnce(new Error("Access denied"))
      .mockResolvedValueOnce({});

    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "bucket",
        sourceKey: "api/meta.json",
        destinationBucket: "bucket",
        destinationKey: "api/meta2.json",
        size: 2,
      }),
    ).rejects.toThrow("Access denied");

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
      "UploadPartCopyCommand",
      "AbortMultipartUploadCommand",
    ]);
  });
});
