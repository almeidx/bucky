import { Readable } from "node:stream";
import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter copy metadata", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("encodes copy metadata operations", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValue({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "folder/a b.txt",
      destinationBucket: "dest",
      destinationKey: "copy.txt",
    });
    await adapter.rewriteMetadata({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "manifest.json",
      storageClass: "STANDARD",
      contentType: "application/json",
      contentDisposition: 'attachment; filename="manifest.json"',
      contentEncoding: "gzip",
      cacheControl: "max-age=3600",
      userMetadata: { env: "prod" },
    });

    expect(awsMock.send.mock.calls[0]?.[0]?.input.CopySource).toBe("bucket/folder/a%20b.txt");
    expect(awsMock.send.mock.calls[0]?.[0]?.input.TaggingDirective).toBe("COPY");
    expect(awsMock.send.mock.calls[1]?.[0]?.input.MetadataDirective).toBe("REPLACE");
    expect(awsMock.send.mock.calls[1]?.[0]?.input.TaggingDirective).toBe("COPY");
    expect(awsMock.send.mock.calls[1]?.[0]?.input.ContentDisposition).toBe(
      'attachment; filename="manifest.json"',
    );
    expect(awsMock.send.mock.calls[1]?.[0]?.input.ContentEncoding).toBe("gzip");
    expect(awsMock.send.mock.calls[1]?.[0]?.input.CacheControl).toBe("max-age=3600");
    expect(awsMock.send.mock.calls[1]?.[0]?.input.StorageClass).toBe("STANDARD");
  });

  it("normalizes metadata rewrite user metadata keys before SDK copy", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValue({});

    await adapter.rewriteMetadata({
      connectionId: " conn " as ConnectionId,
      bucket: " bucket ",
      key: " manifest.json ",
      storageClass: " Standard ",
      contentType: " application/json ",
      contentDisposition: " ",
      contentEncoding: "\tgzip\t",
      cacheControl: " max-age=3600 ",
      userMetadata: { " x-amz-meta-owner ": "ops" },
    });

    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("CopyObjectCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: " manifest.json ",
        CopySource: "bucket/%20manifest.json%20",
        StorageClass: "STANDARD",
        ContentType: "application/json",
        ContentDisposition: undefined,
        ContentEncoding: "gzip",
        CacheControl: "max-age=3600",
      }),
    );
    expect(awsMock.send.mock.calls[0]?.[0]?.input.Metadata).toEqual({ owner: "ops" });
  });

  it("uses client-side metadata rewrite for Cloudflare R2", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "cloudflare-r2",
        endpoint: "https://account.r2.cloudflarestorage.com",
        region: "auto",
      },
    );
    const body = Readable.from(["{}"]);
    awsMock.send
      .mockResolvedValueOnce({
        Body: body,
        ContentLength: 2,
        ContentType: "application/json",
        Metadata: { old: "value" },
      })
      .mockResolvedValueOnce({});

    await adapter.rewriteMetadata({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "api/meta.json",
      contentType: "application/manifest+json",
      contentEncoding: "br",
      cacheControl: "max-age=120",
      storageClass: "STANDARD",
      userMetadata: { owner: "ops" },
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta.json",
    });
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta.json",
      Body: body,
      ContentLength: 2,
      ContentType: "application/manifest+json",
      ContentDisposition: undefined,
      ContentEncoding: "br",
      CacheControl: "max-age=120",
      Metadata: { owner: "ops" },
      StorageClass: "STANDARD",
    });
  });
});
