import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter direct jump", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("resolves direct jumps to an exact object", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({ ContentLength: 12, Metadata: {} })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        CommonPrefixes: [],
        Contents: [{ Key: "folder/manifest.json", Size: 12 }],
        IsTruncated: false,
      });

    const result = await adapter.directJump(
      "conn" as ConnectionId,
      "bucket",
      "folder/manifest.json",
    );

    expect(result.treatedAs).toBe("object");
    expect(result.prefix).toBe("folder/");
    expect(result.selectedKey).toBe("folder/manifest.json");
  });

  it("preserves leading and trailing spaces in raw direct-jump keys", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({ ContentLength: 12, Metadata: {} })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        CommonPrefixes: [],
        Contents: [{ Key: " report.txt ", Size: 12 }],
        IsTruncated: false,
      });

    const result = await adapter.directJump("conn" as ConnectionId, "bucket", " report.txt ");

    expect(awsMock.send.mock.calls[0]?.[0]?.input.Key).toBe(" report.txt ");
    expect(result.treatedAs).toBe("object");
    expect(result.prefix).toBe("");
    expect(result.selectedKey).toBe(" report.txt ");
  });

  it.each([
    ["", "bucket"],
    ["/", "bucket"],
  ])("resolves %s direct jumps to the bucket root prefix", async (input, expectedBucket) => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      CommonPrefixes: [{ Prefix: "logs/" }],
      Contents: [],
      IsTruncated: false,
    });

    const result = await adapter.directJump("conn" as ConnectionId, "bucket", input);

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "ListObjectsV2Command",
    ]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ Bucket: expectedBucket, Prefix: "" }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        bucket: expectedBucket,
        prefix: "",
        treatedAs: "prefix",
      }),
    );
  });

  it("resolves explicit trailing-slash direct jumps as prefixes without object probes", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      CommonPrefixes: [{ Prefix: "logs/daily/" }],
      Contents: [],
      IsTruncated: false,
    });

    const result = await adapter.directJump("conn" as ConnectionId, "bucket", "logs/");

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "ListObjectsV2Command",
    ]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ Bucket: "bucket", Prefix: "logs/" }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        bucket: "bucket",
        prefix: "logs/",
        treatedAs: "prefix",
      }),
    );
  });

  it("falls back from missing exact object to prefix listing", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockRejectedValueOnce({
        name: "NoSuchKey",
        message: "missing",
        $metadata: { httpStatusCode: 404 },
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        CommonPrefixes: [],
        Contents: [{ Key: "logs/item.txt", Size: 1 }],
        IsTruncated: false,
      });

    const result = await adapter.directJump("conn" as ConnectionId, "bucket", "logs");

    expect(result.treatedAs).toBe("prefix");
    expect(result.prefix).toBe("logs/");
  });

  it("keeps non-not-found direct-jump failures from falling back to prefixes", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockRejectedValueOnce({
        name: "AccessDenied",
        message: "denied",
        $metadata: { httpStatusCode: 403 },
      })
      .mockResolvedValueOnce({});

    await expect(adapter.directJump("conn" as ConnectionId, "bucket", "logs")).rejects.toEqual(
      expect.objectContaining({
        category: "access-denied",
      }),
    );
    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetBucketVersioningCommand",
    ]);
  });
});
