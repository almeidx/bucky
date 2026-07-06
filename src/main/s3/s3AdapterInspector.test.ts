import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter inspector", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("heads an object and builds inspector details", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        LastModified: new Date("2026-06-05T03:15:00.000Z"),
        ETag: '"d41d8cd98f00b204e9800998ecf8427e"',
        ContentType: "application/json",
        ContentDisposition: 'attachment; filename="manifest.json"',
        ContentEncoding: "gzip",
        CacheControl: "max-age=3600",
        ChecksumSHA256: "LPJNul+wow4m6DsqxbninhsWHlwfp0JecwQzYpOLmCQ=",
        Metadata: { env: "prod" },
      })
      .mockResolvedValueOnce({ Status: "Enabled" });

    const result = await adapter.headObject("conn" as ConnectionId, "bucket", "manifest.json");

    expect(awsMock.send.mock.calls[0]?.[0]?.input.ChecksumMode).toBe("ENABLED");
    expect(result.s3Uri).toBe("s3://bucket/manifest.json");
    expect(result.lastModified).toBe("2026-06-05T03:15:00.000Z");
    expect(result.checksum?.sha256).toBe("LPJNul+wow4m6DsqxbninhsWHlwfp0JecwQzYpOLmCQ=");
    expect(result.contentDisposition).toBe('attachment; filename="manifest.json"');
    expect(result.contentEncoding).toBe("gzip");
    expect(result.cacheControl).toBe("max-age=3600");
    expect(result.versioningWarning).toContain("versioned");
    expect(result.detectedRegion).toBe("us-east-1");
  });

  it("normalizes inspector object identity before provider reads", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        TagSet: [{ Key: "env", Value: "prod" }],
      });

    const result = await adapter.headObject(
      " conn " as ConnectionId,
      " bucket ",
      " manifest.json ",
      true,
    );

    expect(result).toEqual(
      expect.objectContaining({
        bucket: "bucket",
        key: " manifest.json ",
        tags: { env: "prod" },
      }),
    );
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: " manifest.json ",
        ChecksumMode: "ENABLED",
      }),
    );
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: " manifest.json ",
      }),
    );
  });

  it("reports remembered per-bucket regions in inspector details", async () => {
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
      .mockResolvedValueOnce({ ContentLength: 12, Metadata: {} })
      .mockResolvedValueOnce({});

    const result = await adapter.headObject("conn" as ConnectionId, "bucket", "manifest.json");

    expect(result.detectedRegion).toBe("eu-west-1");
    expect(awsMock.clientConfigs[0]).toEqual(expect.objectContaining({ region: "eu-west-1" }));
  });

  it("rejects malformed inspector object identity before provider reads", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.headObject(" " as ConnectionId, "bucket", "manifest.json"),
    ).rejects.toThrow("Connection id must not be empty.");
    await expect(
      adapter.headObject("conn" as ConnectionId, {} as unknown as string, "manifest.json"),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(adapter.headObject("conn" as ConnectionId, "bucket", "")).rejects.toThrow(
      "Object key must not be empty.",
    );

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("normalizes missing-object head failures for inspector callers", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockRejectedValueOnce({
        name: "NoSuchKey",
        message: "The specified key does not exist.",
        $metadata: { httpStatusCode: 404, requestId: "REQ-HEAD-MISSING" },
      })
      .mockResolvedValueOnce({});

    await expect(
      adapter.headObject("conn" as ConnectionId, "bucket", "missing.txt"),
    ).rejects.toEqual(
      expect.objectContaining({
        category: "not-found",
        providerRequestId: "REQ-HEAD-MISSING",
        hint: expect.stringContaining("object-vs-prefix ambiguity"),
      }),
    );
  });
});
