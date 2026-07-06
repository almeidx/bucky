import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter multipart copy variants", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("reuses the destination client for same-bucket multipart copy", async () => {
    const adapter = await createAdapter(
      {},
      {
        region: "us-east-1",
        bucketRegions: {
          bucket: "eu-west-1",
        },
      },
    );
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "application/octet-stream",
        Metadata: { env: "prod" },
      })
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-1"' } })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-2"' } })
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "large.bin",
      destinationBucket: "bucket",
      destinationKey: "copy.bin",
      size: 6 * 1024 * 1024 * 1024,
    });

    expect(awsMock.clientConfigs).toEqual([expect.objectContaining({ region: "eu-west-1" })]);
    expect(awsMock.sendClientConfigs).toEqual([
      expect.objectContaining({ region: "eu-west-1" }),
      expect.objectContaining({ region: "eu-west-1" }),
      expect.objectContaining({ region: "eu-west-1" }),
      expect.objectContaining({ region: "eu-west-1" }),
      expect.objectContaining({ region: "eu-west-1" }),
      expect.objectContaining({ region: "eu-west-1" }),
    ]);
    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
      "UploadPartCopyCommand",
      "UploadPartCopyCommand",
      "CompleteMultipartUploadCommand",
    ]);
    expect(awsMock.send.mock.calls[3]?.[0]?.input.CopySource).toBe("bucket/large.bin");
  });

  it("allows integration tests to lower the multipart copy threshold", async () => {
    const adapter = await createAdapter({}, {}, undefined, { multipartCopyThresholdBytes: 1 });
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-1"' } })
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "small.txt",
      destinationBucket: "bucket",
      destinationKey: "copied-small.txt",
      size: 2,
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
      "UploadPartCopyCommand",
      "CompleteMultipartUploadCommand",
    ]);
    expect(awsMock.send.mock.calls[3]?.[0]?.input.CopySourceRange).toBe("bytes=0-1");
  });

  it("continues multipart copy without tags when source tag reading fails", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "application/octet-stream",
        Metadata: { env: "prod" },
      })
      .mockRejectedValueOnce(new Error("tag read failed"))
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-1"' } })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-2"' } })
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "source",
      sourceKey: "large.bin",
      destinationBucket: "dest",
      destinationKey: "large.bin",
      size: 6 * 1024 * 1024 * 1024,
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
      "UploadPartCopyCommand",
      "UploadPartCopyCommand",
      "CompleteMultipartUploadCommand",
    ]);
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "dest",
        Key: "large.bin",
        Metadata: { env: "prod" },
        Tagging: undefined,
      }),
    );
  });

  it("passes abort signals through multipart copy SDK calls", async () => {
    const adapter = await createAdapter();
    const controller = new AbortController();
    awsMock.send
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-1"' } })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-2"' } })
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "source",
      sourceKey: "large.bin",
      destinationBucket: "dest",
      destinationKey: "large.bin",
      size: 6 * 1024 * 1024 * 1024,
      abortSignal: controller.signal,
    });

    expect(awsMock.send.mock.calls.map((call) => call[1])).toEqual([
      { abortSignal: controller.signal },
      { abortSignal: controller.signal },
      { abortSignal: controller.signal },
      { abortSignal: controller.signal },
      { abortSignal: controller.signal },
      { abortSignal: controller.signal },
    ]);
  });
});
