import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter bucket listing", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("lists discovered buckets and validates missing pinned buckets", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: ["visible", "manual"] });
    awsMock.send
      .mockResolvedValueOnce({
        Buckets: [
          { Name: "visible", CreationDate: new Date("2026-06-01T00:00:00.000Z") },
          { Name: "invalid-date", CreationDate: new Date(Number.NaN) },
          { Name: "string-date", CreationDate: "not-a-date" as unknown as Date },
          { Name: 123 },
        ],
      })
      .mockResolvedValueOnce({});

    const result = await adapter.listBuckets("conn" as ConnectionId);

    expect(result).toEqual([
      {
        name: "visible",
        status: "verified",
        creationDate: "2026-06-01T00:00:00.000Z",
        manuallyPinned: false,
      },
      {
        name: "invalid-date",
        status: "verified",
        creationDate: undefined,
        manuallyPinned: false,
      },
      {
        name: "string-date",
        status: "verified",
        creationDate: undefined,
        manuallyPinned: false,
      },
      {
        name: "manual",
        status: "verified",
        manuallyPinned: true,
      },
    ]);
    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "ListBucketsCommand",
      "HeadBucketCommand",
    ]);
  });

  it("validates manually pinned buckets when bucket discovery is denied", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: ["manual"] });
    awsMock.send
      .mockRejectedValueOnce({ name: "AccessDenied", message: "ListBuckets denied" })
      .mockResolvedValueOnce({});

    const result = await adapter.listBuckets("conn" as ConnectionId);

    expect(result).toEqual([
      {
        name: "manual",
        status: "verified",
        manuallyPinned: true,
      },
    ]);
  });

  it("uses remembered bucket regions for manually pinned bucket validation", async () => {
    const adapter = await createAdapter(
      {},
      {
        region: "us-east-1",
        pinnedBuckets: ["manual"],
        bucketRegions: {
          manual: "eu-west-1",
        },
      },
    );
    awsMock.send.mockResolvedValueOnce({ Buckets: [] }).mockResolvedValueOnce({});

    const result = await adapter.listBuckets("conn" as ConnectionId);

    expect(result).toEqual([
      {
        name: "manual",
        status: "verified",
        manuallyPinned: true,
      },
    ]);
    expect(awsMock.clientConfigs).toEqual([
      expect.objectContaining({ region: "us-east-1" }),
      expect.objectContaining({ region: "eu-west-1" }),
    ]);
    expect(awsMock.sendClientConfigs).toEqual([
      expect.objectContaining({ region: "us-east-1" }),
      expect.objectContaining({ region: "eu-west-1" }),
    ]);
  });

  it("does not fall back to pinned buckets when bucket discovery fails from signature errors", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: ["manual"] });
    awsMock.send.mockRejectedValueOnce({
      name: "SignatureDoesNotMatch",
      message: "The request signature did not match.",
      $metadata: { httpStatusCode: 403, requestId: "REQ-SIG" },
    });

    await expect(adapter.listBuckets("conn" as ConnectionId)).rejects.toEqual(
      expect.objectContaining({
        name: "SignatureDoesNotMatch",
        message: "The request signature did not match.",
      }),
    );

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "ListBucketsCommand",
    ]);
  });

  it("validates manually pinned buckets with a minimal list when HeadBucket is denied", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: ["manual"] });
    awsMock.send
      .mockResolvedValueOnce({ Buckets: [] })
      .mockRejectedValueOnce({ name: "AccessDenied", message: "HeadBucket denied" })
      .mockResolvedValueOnce({ Contents: [], IsTruncated: false });

    const result = await adapter.listBuckets("conn" as ConnectionId);

    expect(result).toEqual([
      {
        name: "manual",
        status: "verified",
        manuallyPinned: true,
      },
    ]);
    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "ListBucketsCommand",
      "HeadBucketCommand",
      "ListObjectsV2Command",
    ]);
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual({
      Bucket: "manual",
      Prefix: "",
      Delimiter: "/",
      MaxKeys: 1,
    });
  });

  it("keeps unreachable manually pinned buckets unverified", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: ["manual"] });
    awsMock.send
      .mockResolvedValueOnce({ Buckets: [] })
      .mockRejectedValueOnce({ name: "NoSuchBucket", message: "missing bucket" })
      .mockRejectedValueOnce({ name: "NoSuchBucket", message: "missing bucket" });

    const result = await adapter.listBuckets("conn" as ConnectionId);

    expect(result).toEqual([
      {
        name: "manual",
        status: "unverified",
        manuallyPinned: true,
      },
    ]);
  });
});
