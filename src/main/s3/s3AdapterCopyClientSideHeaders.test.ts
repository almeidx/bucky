import { Readable } from "node:stream";
import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter client-side copy source headers", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("preserves source headers during Cloudflare R2 client-side copy", async () => {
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
        ContentDisposition: "inline",
        ContentEncoding: "gzip",
        CacheControl: "max-age=60",
        Metadata: { owner: "ops" },
        StorageClass: "STANDARD",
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
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta.json",
    });
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta2.json",
      Body: body,
      ContentLength: 2,
      ContentType: "application/json",
      ContentDisposition: "inline",
      ContentEncoding: "gzip",
      CacheControl: "max-age=60",
      Metadata: { owner: "ops" },
      StorageClass: "STANDARD",
    });
  });

  it("drops malformed source headers during Cloudflare R2 client-side copy", async () => {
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
        ContentLength: -1,
        ContentType: "  ",
        ContentDisposition: 123,
        ContentEncoding: "",
        CacheControl: ["max-age=60"],
        Metadata: { " owner ": "ops", OWNER: "duplicate", blank: "", bad: 12 },
        StorageClass: "  ",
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
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta2.json",
      Body: body,
      ContentLength: undefined,
      ContentType: undefined,
      ContentDisposition: undefined,
      ContentEncoding: undefined,
      CacheControl: undefined,
      Metadata: { owner: "ops", blank: "" },
      StorageClass: undefined,
    });
  });

  it("streams Cloudflare R2 copies with an empty metadata map when source metadata is absent", async () => {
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
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: "api/meta2.json",
        Body: body,
        ContentLength: 2,
        ContentType: "application/json",
        Metadata: {},
        StorageClass: undefined,
      }),
    );
  });
});
