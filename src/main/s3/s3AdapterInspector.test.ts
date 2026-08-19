import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

type InspectorAdapter = Awaited<ReturnType<typeof createAdapter>>;

function sentCommandNames(): (string | undefined)[] {
  return awsMock.send.mock.calls.map((call) => call[0]?.constructor.name);
}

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

  it("normalizes all supported inspector checksum headers independently", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        ChecksumCRC32: " crc32-base64 ",
        ChecksumCRC32C: "crc32c-base64",
        ChecksumSHA1: "sha1-base64",
        ChecksumSHA256: "sha256-base64",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        ContentLength: 12,
        ETag: " \t ",
        ChecksumCRC32: "crc32-base64",
        ChecksumCRC32C: " \n ",
        ChecksumSHA1: undefined,
        ChecksumSHA256: 123,
        Metadata: {},
      })
      .mockResolvedValueOnce({});

    const complete = await adapter.headObject("conn" as ConnectionId, "bucket", "checksummed.bin");
    const partial = await adapter.headObject("conn" as ConnectionId, "bucket", "partial.bin");

    expect(complete.checksum).toEqual({
      crc32: "crc32-base64",
      crc32c: "crc32c-base64",
      sha1: "sha1-base64",
      sha256: "sha256-base64",
    });
    expect(partial.etag).toBeUndefined();
    expect(partial.checksum).toEqual({ crc32: "crc32-base64" });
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

  it("passes abort signals through inspector head, versioning, and tag reads", async () => {
    const adapter = await createAdapter();
    const controller = new AbortController();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        Metadata: {},
      })
      .mockResolvedValueOnce({ Status: "Enabled" })
      .mockResolvedValueOnce({
        TagSet: [{ Key: "env", Value: "prod" }],
      });

    const result = await adapter.headObject(
      "conn" as ConnectionId,
      "bucket",
      "manifest.json",
      true,
      { abortSignal: controller.signal },
    );

    expect(result.tags).toEqual({ env: "prod" });
    expect(sentCommandNames()).toEqual([
      "HeadObjectCommand",
      "GetBucketVersioningCommand",
      "GetObjectTaggingCommand",
    ]);
    expect(awsMock.send.mock.calls[0]?.[1]).toEqual({ abortSignal: controller.signal });
    expect(awsMock.send.mock.calls[1]?.[1]).toEqual({ abortSignal: controller.signal });
    expect(awsMock.send.mock.calls[2]?.[1]).toEqual({ abortSignal: controller.signal });
  });

  it("keeps inspector details usable when tag loading fails", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce({ name: "AccessDenied", message: "Tag read denied" });

    const result = await adapter.headObject(
      "conn" as ConnectionId,
      "bucket",
      "manifest.json",
      true,
    );

    expect(result).toEqual(
      expect.objectContaining({
        bucket: "bucket",
        key: "manifest.json",
        tags: undefined,
      }),
    );
  });

  it("shows inspector versioning warnings for suspended bucket versioning", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        Metadata: {},
      })
      .mockResolvedValueOnce({ Status: "Suspended" });

    const result = await adapter.headObject("conn" as ConnectionId, "bucket", "manifest.json");

    expect(result.versioningWarning).toContain("delete markers");
  });

  it("keeps inspector details usable when bucket versioning cannot be read", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        Metadata: {},
      })
      .mockRejectedValueOnce({
        name: "AccessDenied",
        message: "Versioning read denied",
      });

    const result = await adapter.headObject("conn" as ConnectionId, "bucket", "manifest.json");

    expect(result).toEqual(
      expect.objectContaining({
        bucket: "bucket",
        key: "manifest.json",
        versioningWarning: undefined,
      }),
    );
    expect(sentCommandNames()).toEqual(["HeadObjectCommand", "GetBucketVersioningCommand"]);
  });

  it("keeps inspector details usable when bucket versioning status is malformed", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        Metadata: {},
      })
      .mockResolvedValueOnce({ Status: 123 });

    const result = await adapter.headObject("conn" as ConnectionId, "bucket", "manifest.json");

    expect(result.versioningWarning).toBeUndefined();
  });

  it("normalizes bucket versioning identity before provider reads", async () => {
    const adapter = await createAdapter();
    const controller = new AbortController();
    awsMock.send.mockResolvedValueOnce({ Status: "Enabled" });

    const status = await adapter.bucketVersioning(" conn " as ConnectionId, " bucket ", {
      abortSignal: controller.signal,
    });

    expect(status).toBe("Enabled");
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("GetBucketVersioningCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({ Bucket: "bucket" });
    expect(awsMock.send.mock.calls[0]?.[1]).toEqual({ abortSignal: controller.signal });
  });

  it("normalizes malformed bucket versioning status to unknown", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({ Status: { malformed: true } });

    const status = await adapter.bucketVersioning("conn" as ConnectionId, "bucket");

    expect(status).toBeUndefined();
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("GetBucketVersioningCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({ Bucket: "bucket" });
  });

  it.each([
    [
      "inspector object",
      (adapter: InspectorAdapter) =>
        [
          [
            () => adapter.headObject(" " as ConnectionId, "bucket", "manifest.json"),
            "Connection id must not be empty.",
          ],
          [
            () =>
              adapter.headObject("conn" as ConnectionId, {} as unknown as string, "manifest.json"),
            "Bucket must be a string.",
          ],
          [
            () => adapter.headObject("conn" as ConnectionId, "bucket", ""),
            "Object key must not be empty.",
          ],
        ] as [() => Promise<unknown>, string][],
    ],
    [
      "bucket versioning",
      (adapter: InspectorAdapter) =>
        [
          [
            () => adapter.bucketVersioning(" " as ConnectionId, "bucket"),
            "Connection id must not be empty.",
          ],
          [
            () => adapter.bucketVersioning("conn" as ConnectionId, [] as unknown as string),
            "Bucket must be a string.",
          ],
          [
            () => adapter.bucketVersioning("conn" as ConnectionId, " "),
            "Bucket must not be empty.",
          ],
        ] as [() => Promise<unknown>, string][],
    ],
  ])("rejects malformed %s identity before provider reads", async (_label, cases) => {
    const adapter = await createAdapter();

    for (const [invoke, message] of cases(adapter)) {
      await expect(invoke()).rejects.toThrow(message);
    }

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });
});
