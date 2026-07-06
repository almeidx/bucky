import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter multipart copy", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("uses multipart copy for objects above the single-copy limit", async () => {
    const adapter = await createAdapter(
      {},
      {
        region: "us-east-1",
        bucketRegions: {
          source: "us-west-2",
          dest: "eu-central-1",
        },
      },
    );
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: " application/octet-stream ",
        ContentDisposition: " \t ",
        ContentEncoding: "\tgzip\t",
        CacheControl: " max-age=3600 ",
        Metadata: { " env ": "prod", Env: "stage", bad: 123, empty: "", " ": "ignored" },
      })
      .mockResolvedValueOnce({
        TagSet: [
          { Key: "team", Value: "platform" },
          { Key: "empty" },
          { Key: 123 as unknown as string, Value: "ignored" },
          { Key: "bad-value", Value: 123 as unknown as string },
        ],
      })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-1"' } })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-2"' } })
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: " conn " as ConnectionId,
      sourceBucket: " source ",
      sourceKey: " large.bin ",
      destinationBucket: " dest ",
      destinationKey: " copy.bin ",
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
    expect(awsMock.clientConfigs).toEqual([
      expect.objectContaining({ region: "eu-central-1" }),
      expect.objectContaining({ region: "us-west-2" }),
    ]);
    expect(awsMock.sendClientConfigs).toEqual([
      expect.objectContaining({ region: "us-west-2" }),
      expect.objectContaining({ region: "us-west-2" }),
      expect.objectContaining({ region: "eu-central-1" }),
      expect.objectContaining({ region: "eu-central-1" }),
      expect.objectContaining({ region: "eu-central-1" }),
      expect.objectContaining({ region: "eu-central-1" }),
    ]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "source",
        Key: " large.bin ",
      }),
    );
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "dest",
        Key: " copy.bin ",
        ContentType: "application/octet-stream",
        ContentDisposition: undefined,
        ContentEncoding: "gzip",
        CacheControl: "max-age=3600",
        Metadata: { empty: "", env: "prod" },
        Tagging: "team=platform&empty=",
      }),
    );
    expect(awsMock.send.mock.calls[3]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "dest",
        Key: " copy.bin ",
        CopySource: "source/%20large.bin%20",
      }),
    );
    expect(awsMock.send.mock.calls[3]?.[0]?.input.CopySourceRange).toBe("bytes=0-5368709119");
    expect(awsMock.send.mock.calls[4]?.[0]?.input.CopySourceRange).toBe(
      "bytes=5368709120-6442450943",
    );
    expect(awsMock.send.mock.calls[5]?.[0]?.input.MultipartUpload.Parts).toEqual([
      { ETag: '"part-1"', PartNumber: 1 },
      { ETag: '"part-2"', PartNumber: 2 },
    ]);
  });
});
