import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter inspector provider metadata", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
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

  it("keeps inspector details usable when provider timestamps are malformed", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: "12" as unknown as number,
        LastModified: "not-a-date" as unknown as Date,
        ETag: 123,
        StorageClass: 456,
        ContentType: { malformed: true },
        ContentDisposition: 789,
        ContentEncoding: false,
        CacheControl: ["bad"],
        ChecksumSHA256: 123,
        Metadata: { " owner ": "ops", Owner: "platform", bad: 123, empty: "", " ": "ignored" },
      })
      .mockResolvedValueOnce({});

    const stringTimestamp = await adapter.headObject(
      "conn" as ConnectionId,
      "bucket",
      "manifest.json",
    );

    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        LastModified: new Date(Number.NaN),
        Metadata: {},
      })
      .mockResolvedValueOnce({});

    const invalidDate = await adapter.headObject("conn" as ConnectionId, "bucket", "manifest.json");

    expect(stringTimestamp.lastModified).toBeUndefined();
    expect(stringTimestamp.size).toBeUndefined();
    expect(stringTimestamp.etag).toBeUndefined();
    expect(stringTimestamp.storageClass).toBeUndefined();
    expect(stringTimestamp.contentType).toBeUndefined();
    expect(stringTimestamp.contentDisposition).toBeUndefined();
    expect(stringTimestamp.contentEncoding).toBeUndefined();
    expect(stringTimestamp.cacheControl).toBeUndefined();
    expect(stringTimestamp.checksum).toBeUndefined();
    expect(stringTimestamp.metadata).toEqual({ empty: "", owner: "ops" });
    expect(invalidDate.lastModified).toBeUndefined();
  });

  it("drops blank provider inspector system metadata", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        LastModified: new Date("2026-06-05T03:15:00.000Z"),
        StorageClass: " \t ",
        ContentType: " \n ",
        ContentDisposition: "\t",
        ContentEncoding: "",
        CacheControl: "   ",
        Metadata: {},
      })
      .mockResolvedValueOnce({});

    const details = await adapter.headObject("conn" as ConnectionId, "bucket", "manifest.json");

    expect(details.storageClass).toBeUndefined();
    expect(details.contentType).toBeUndefined();
    expect(details.contentDisposition).toBeUndefined();
    expect(details.contentEncoding).toBeUndefined();
    expect(details.cacheControl).toBeUndefined();
    expect(details.size).toBe(12);
    expect(details.lastModified).toBe("2026-06-05T03:15:00.000Z");
  });
});
