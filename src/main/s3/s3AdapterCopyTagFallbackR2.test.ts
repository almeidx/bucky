import { Readable } from "node:stream";
import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter copy tag fallback R2", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("derives R2 tag-copy capabilities from custom Cloudflare R2 endpoints", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "custom",
        endpoint: "https://account.eu.r2.cloudflarestorage.com",
        region: "auto",
      },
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
    });
    await expect(
      adapter.getTags("conn" as ConnectionId, "bucket", "api/meta2.json"),
    ).rejects.toThrow("Object tags are not supported by this provider.");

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
