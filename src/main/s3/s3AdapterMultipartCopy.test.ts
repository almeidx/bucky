import { Readable } from "node:stream";
import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

const MULTIPART_SIZE = 6 * 1024 * 1024 * 1024;

type Adapter = Awaited<ReturnType<typeof createAdapter>>;

function copyLargeObject(adapter: Adapter, patch: Record<string, unknown> = {}): Promise<unknown> {
  return adapter.copyObject({
    connectionId: "conn" as ConnectionId,
    sourceBucket: "source",
    sourceKey: "large.bin",
    destinationBucket: "dest",
    destinationKey: "large.bin",
    size: MULTIPART_SIZE,
    ...patch,
  });
}

function sentCommandNames(): Array<string | undefined> {
  return awsMock.send.mock.calls.map((call) => call[0]?.constructor.name);
}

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
        ContentLength: MULTIPART_SIZE,
        ETag: '"source-etag"',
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
      size: MULTIPART_SIZE,
    });

    expect(sentCommandNames()).toEqual([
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
        ContentLength: MULTIPART_SIZE,
        ETag: '"source-etag"',
        ContentType: "application/octet-stream",
        Metadata: { env: "prod" },
      })
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-1"' } })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-2"' } })
      .mockResolvedValueOnce({});

    await copyLargeObject(adapter, {
      sourceBucket: "bucket",
      destinationBucket: "bucket",
      destinationKey: "copy.bin",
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
    expect(sentCommandNames()).toEqual([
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
        ContentLength: 2,
        ETag: '"source-etag"',
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-1"' } })
      .mockResolvedValueOnce({});

    await copyLargeObject(adapter, {
      sourceBucket: "bucket",
      sourceKey: "small.txt",
      destinationBucket: "bucket",
      destinationKey: "copied-small.txt",
      size: 2,
    });

    expect(sentCommandNames()).toEqual([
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
        ContentLength: MULTIPART_SIZE,
        ETag: '"source-etag"',
        ContentType: "application/octet-stream",
        Metadata: { env: "prod" },
      })
      .mockRejectedValueOnce(new Error("tag read failed"))
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-1"' } })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-2"' } })
      .mockResolvedValueOnce({});

    await copyLargeObject(adapter);

    expect(sentCommandNames()).toEqual([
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
      .mockResolvedValueOnce({ ContentLength: MULTIPART_SIZE, ETag: '"source-etag"' })
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-1"' } })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-2"' } })
      .mockResolvedValueOnce({});

    await copyLargeObject(adapter, { abortSignal: controller.signal });

    expect(awsMock.send.mock.calls.map((call) => call[1])).toEqual([
      { abortSignal: controller.signal },
      { abortSignal: controller.signal },
      { abortSignal: controller.signal },
      { abortSignal: controller.signal },
      { abortSignal: controller.signal },
      { abortSignal: controller.signal },
    ]);
  });

  it("falls back to client-side copy when multipart part copy is unsupported", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "minio", endpoint: "https://objects.example" },
      undefined,
      { multipartCopyThresholdBytes: 1 },
    );
    const body = Readable.from(["{}"]);
    const unsupportedPartCopy = Object.assign(new Error("UploadPartCopy is not implemented"), {
      Code: "NotImplemented",
    });
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 2,
        ETag: '"source-etag"',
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

    await copyLargeObject(adapter, {
      sourceBucket: "bucket",
      sourceKey: "api/meta.json",
      destinationBucket: "bucket",
      destinationKey: "api/meta2.json",
      size: 2,
    });

    expect(sentCommandNames()).toEqual([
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
      { provider: "minio", endpoint: "https://objects.example" },
      undefined,
      { multipartCopyThresholdBytes: 1 },
    );
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 2,
        ETag: '"source-etag"',
        ContentType: "application/json",
        Metadata: { owner: "ops" },
      })
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockRejectedValueOnce(new Error("Access denied"))
      .mockResolvedValueOnce({});

    await expect(
      copyLargeObject(adapter, {
        sourceBucket: "bucket",
        sourceKey: "api/meta.json",
        destinationBucket: "bucket",
        destinationKey: "api/meta2.json",
        size: 2,
      }),
    ).rejects.toThrow("Access denied");

    expect(sentCommandNames()).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
      "UploadPartCopyCommand",
      "AbortMultipartUploadCommand",
    ]);
  });

  it.each([
    {
      label: "the provider omits the upload id",
      mockProvider: () => {
        awsMock.send
          .mockResolvedValueOnce({ ContentLength: MULTIPART_SIZE, ETag: '"source-etag"' })
          .mockResolvedValueOnce({ TagSet: [] })
          .mockResolvedValueOnce({});
      },
      message: "Provider did not return a multipart upload id.",
      commands: ["HeadObjectCommand", "GetObjectTaggingCommand", "CreateMultipartUploadCommand"],
      finalInput: {},
    },
    {
      label: "the provider returns a malformed upload id",
      mockProvider: () => {
        awsMock.send
          .mockResolvedValueOnce({ ContentLength: MULTIPART_SIZE, ETag: '"source-etag"' })
          .mockResolvedValueOnce({ TagSet: [] })
          .mockResolvedValueOnce({ UploadId: 123 as unknown as string });
      },
      message: "Provider did not return a multipart upload id.",
      commands: ["HeadObjectCommand", "GetObjectTaggingCommand", "CreateMultipartUploadCommand"],
      finalInput: {},
    },
    {
      label: "a part copy fails",
      mockProvider: () => {
        awsMock.send
          .mockResolvedValueOnce({ ContentLength: MULTIPART_SIZE, ETag: '"source-etag"' })
          .mockResolvedValueOnce({ TagSet: [] })
          .mockResolvedValueOnce({ UploadId: "upload-1" })
          .mockRejectedValueOnce(new Error("part failed"))
          .mockResolvedValueOnce({});
      },
      message: "part failed",
      commands: [
        "HeadObjectCommand",
        "GetObjectTaggingCommand",
        "CreateMultipartUploadCommand",
        "UploadPartCopyCommand",
        "AbortMultipartUploadCommand",
      ],
      finalInput: {},
    },
    {
      label: "a copied part has no ETag and the abort itself fails",
      mockProvider: () => {
        awsMock.send
          .mockResolvedValueOnce({ ContentLength: MULTIPART_SIZE, ETag: '"source-etag"' })
          .mockResolvedValueOnce({ TagSet: [] })
          .mockResolvedValueOnce({ UploadId: "upload-1" })
          .mockResolvedValueOnce({ CopyPartResult: {} })
          .mockRejectedValueOnce(new Error("abort failed"));
      },
      message: "Provider did not return an ETag for copied part 1.",
      commands: [
        "HeadObjectCommand",
        "GetObjectTaggingCommand",
        "CreateMultipartUploadCommand",
        "UploadPartCopyCommand",
        "AbortMultipartUploadCommand",
      ],
      finalInput: {},
    },
    {
      label: "a copied part ETag is malformed",
      mockProvider: () => {
        awsMock.send
          .mockResolvedValueOnce({ ContentLength: MULTIPART_SIZE, ETag: '"source-etag"' })
          .mockResolvedValueOnce({ TagSet: [] })
          .mockResolvedValueOnce({ UploadId: "upload-1" })
          .mockResolvedValueOnce({ CopyPartResult: { ETag: 123 as unknown as string } })
          .mockResolvedValueOnce({});
      },
      message: "Provider did not return an ETag for copied part 1.",
      commands: [
        "HeadObjectCommand",
        "GetObjectTaggingCommand",
        "CreateMultipartUploadCommand",
        "UploadPartCopyCommand",
        "AbortMultipartUploadCommand",
      ],
      finalInput: { UploadId: "upload-1" },
    },
  ])(
    "fails multipart copy when $label",
    async ({ mockProvider, message, commands, finalInput }) => {
      const adapter = await createAdapter();
      mockProvider();

      await expect(copyLargeObject(adapter)).rejects.toThrow(message);

      expect(sentCommandNames()).toEqual(commands);
      expect(awsMock.send.mock.calls.at(-1)?.[0]?.input).toEqual(
        expect.objectContaining(finalInput),
      );
    },
  );
});
