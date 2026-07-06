import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter multipart copy failures", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("fails multipart copy before copying parts when the provider omits the upload id", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({});

    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "source",
        sourceKey: "large.bin",
        destinationBucket: "dest",
        destinationKey: "large.bin",
        size: 6 * 1024 * 1024 * 1024,
      }),
    ).rejects.toThrow("Provider did not return a multipart upload id.");

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
    ]);
  });

  it("fails multipart copy before copying parts when the provider returns a malformed upload id", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: 123 as unknown as string });

    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "source",
        sourceKey: "large.bin",
        destinationBucket: "dest",
        destinationKey: "large.bin",
        size: 6 * 1024 * 1024 * 1024,
      }),
    ).rejects.toThrow("Provider did not return a multipart upload id.");

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
    ]);
  });

  it("aborts multipart copy when a part copy fails", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockRejectedValueOnce(new Error("part failed"))
      .mockResolvedValueOnce({});

    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "source",
        sourceKey: "large.bin",
        destinationBucket: "dest",
        destinationKey: "large.bin",
        size: 6 * 1024 * 1024 * 1024,
      }),
    ).rejects.toThrow("part failed");

    expect(awsMock.send.mock.calls.at(-1)?.[0]?.constructor.name).toBe(
      "AbortMultipartUploadCommand",
    );
  });

  it("aborts multipart copy and keeps the copy error when a copied part has no ETag", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockResolvedValueOnce({ CopyPartResult: {} })
      .mockRejectedValueOnce(new Error("abort failed"));

    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "source",
        sourceKey: "large.bin",
        destinationBucket: "dest",
        destinationKey: "large.bin",
        size: 6 * 1024 * 1024 * 1024,
      }),
    ).rejects.toThrow("Provider did not return an ETag for copied part 1.");

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
      "UploadPartCopyCommand",
      "AbortMultipartUploadCommand",
    ]);
  });

  it("aborts multipart copy when a copied part ETag is malformed", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: 123 as unknown as string } })
      .mockResolvedValueOnce({});

    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "source",
        sourceKey: "large.bin",
        destinationBucket: "dest",
        destinationKey: "large.bin",
        size: 6 * 1024 * 1024 * 1024,
      }),
    ).rejects.toThrow("Provider did not return an ETag for copied part 1.");

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
      "UploadPartCopyCommand",
      "AbortMultipartUploadCommand",
    ]);
    expect(awsMock.send.mock.calls.at(-1)?.[0]?.input).toEqual(
      expect.objectContaining({ UploadId: "upload-1" }),
    );
  });
});
