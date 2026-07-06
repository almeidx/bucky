import { Readable } from "node:stream";
import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter client-side copy", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("uses client-side object copies for Cloudflare R2 single-part copy requests", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "cloudflare-r2",
        endpoint: "https://account.r2.cloudflarestorage.com",
        region: "auto",
      },
    );
    const copyBody = Readable.from(["copy"]);
    const rewriteBody = Readable.from(["rewrite"]);
    awsMock.send
      .mockResolvedValueOnce({
        Body: copyBody,
        ContentLength: 4,
        ContentType: "application/json",
        Metadata: { owner: "ops" },
        StorageClass: "STANDARD",
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: rewriteBody,
        ContentLength: 7,
        ContentType: "text/plain",
        Metadata: { old: "value" },
      })
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "api/meta.json",
      destinationBucket: "bucket",
      destinationKey: "api/meta2.json",
    });
    await adapter.rewriteMetadata({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "api/meta2.json",
      userMetadata: { owner: "ops" },
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "GetObjectCommand",
      "PutObjectCommand",
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta.json",
    });
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: "api/meta2.json",
        Body: copyBody,
        ContentLength: 4,
        ContentType: "application/json",
        Metadata: { owner: "ops" },
        StorageClass: "STANDARD",
      }),
    );
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta2.json",
    });
    expect(awsMock.send.mock.calls[3]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: "api/meta2.json",
        Body: rewriteBody,
        ContentLength: 7,
        ContentType: "text/plain",
        Metadata: { owner: "ops" },
      }),
    );
  });
});
