import { Readable } from "node:stream";
import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter client-side copy R2 variants", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("reuses one effective-region client for Cloudflare R2 cross-bucket client-side copies", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "cloudflare-r2",
        endpoint: "https://account.r2.cloudflarestorage.com",
        region: "auto",
        bucketRegions: {
          source: "auto",
          dest: "auto",
        },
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
      sourceBucket: "source",
      sourceKey: "api/meta.json",
      destinationBucket: "dest",
      destinationKey: "api/meta2.json",
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({
      Bucket: "source",
      Key: "api/meta.json",
    });
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "dest",
        Key: "api/meta2.json",
        Body: body,
        ContentLength: 2,
        ContentType: "application/json",
      }),
    );
    expect(awsMock.clientConfigs).toHaveLength(1);
    expect(awsMock.sendClientConfigs).toHaveLength(2);
    expect(awsMock.sendClientConfigs[0]).toBe(awsMock.clientConfigs[0]);
    expect(awsMock.sendClientConfigs[1]).toBe(awsMock.clientConfigs[0]);
  });

  it("streams Cloudflare R2 copies even when the size crosses the multipart threshold", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "cloudflare-r2",
        endpoint: "https://account.r2.cloudflarestorage.com",
        region: "auto",
      },
      undefined,
      { multipartCopyThresholdBytes: 1 },
    );
    const body = Readable.from(["{}"]);
    awsMock.send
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
        Body: body,
        ContentLength: 2,
        ContentType: "application/json",
        Metadata: { owner: "ops" },
      }),
    );
  });
});
