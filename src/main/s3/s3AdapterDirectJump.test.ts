import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

function sentCommandNames(): (string | undefined)[] {
  return awsMock.send.mock.calls.map((call) => call[0]?.constructor.name);
}

function mockExactObjectHit(key: string): void {
  awsMock.send
    .mockResolvedValueOnce({ ContentLength: 12, Metadata: {} })
    .mockResolvedValueOnce({})
    .mockResolvedValueOnce({
      CommonPrefixes: [],
      Contents: [{ Key: key, Size: 12 }],
      IsTruncated: false,
    });
}

describe("S3Adapter direct jump", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("resolves direct jumps to an exact object", async () => {
    const adapter = await createAdapter();
    mockExactObjectHit("folder/manifest.json");

    const result = await adapter.directJump(
      "conn" as ConnectionId,
      "bucket",
      "folder/manifest.json",
    );

    expect(result.treatedAs).toBe("object");
    expect(result.prefix).toBe("folder/");
    expect(result.selectedKey).toBe("folder/manifest.json");
  });

  it("normalizes connection and bucket identity while preserving literal key spaces", async () => {
    const adapter = await createAdapter();
    mockExactObjectHit(" report.txt ");

    const result = await adapter.directJump(" conn " as ConnectionId, " bucket ", " report.txt ");

    expect(adapter.configStoreMock.findConnection).toHaveBeenCalledWith("conn");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ Bucket: "bucket", Key: " report.txt " }),
    );
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual(
      expect.objectContaining({ Bucket: "bucket", Prefix: "" }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        bucket: "bucket",
        prefix: "",
        selectedKey: " report.txt ",
        treatedAs: "object",
      }),
    );
  });

  it("preserves literal spaces in s3 URI direct-jump keys", async () => {
    const adapter = await createAdapter();
    mockExactObjectHit("folder/ report.txt ");

    const result = await adapter.directJump(
      "conn" as ConnectionId,
      "bucket",
      "s3://archive/folder/ report.txt ",
    );

    expect(awsMock.clientConfigs[0]).toEqual(expect.objectContaining({ region: "us-east-1" }));
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ Bucket: "archive", Key: "folder/ report.txt " }),
    );
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual(
      expect.objectContaining({ Bucket: "archive", Prefix: "folder/" }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        bucket: "archive",
        prefix: "folder/",
        selectedKey: "folder/ report.txt ",
        treatedAs: "object",
      }),
    );
  });

  it.each([
    ["", "bucket"],
    ["/", "bucket"],
    ["s3://archive", "archive"],
    ["s3://archive/", "archive"],
  ])("resolves %s direct jumps to the bucket root prefix", async (input, expectedBucket) => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      CommonPrefixes: [{ Prefix: "logs/" }],
      Contents: [],
      IsTruncated: false,
    });

    const result = await adapter.directJump("conn" as ConnectionId, "bucket", input);

    expect(sentCommandNames()).toEqual(["ListObjectsV2Command"]);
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

  it.each([
    ["logs/", "bucket", "logs/", "logs/daily/"],
    ["s3://archive/folder/", "archive", "folder/", "folder/reports/"],
  ])(
    "resolves explicit trailing-slash %s direct jumps as prefixes without object probes",
    async (input, expectedBucket, expectedPrefix, listedPrefix) => {
      const adapter = await createAdapter();
      awsMock.send.mockResolvedValueOnce({
        CommonPrefixes: [{ Prefix: listedPrefix }],
        Contents: [],
        IsTruncated: false,
      });

      const result = await adapter.directJump("conn" as ConnectionId, "bucket", input);

      expect(sentCommandNames()).toEqual(["ListObjectsV2Command"]);
      expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
        expect.objectContaining({ Bucket: expectedBucket, Prefix: expectedPrefix }),
      );
      expect(result).toEqual(
        expect.objectContaining({
          bucket: expectedBucket,
          prefix: expectedPrefix,
          treatedAs: "prefix",
        }),
      );
    },
  );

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
    expect(sentCommandNames()).toEqual(["HeadObjectCommand", "GetBucketVersioningCommand"]);
  });

  it("rejects malformed direct-jump identity before provider calls", async () => {
    const adapter = await createAdapter();

    await expect(adapter.directJump(" " as ConnectionId, "bucket", "report.txt")).rejects.toThrow(
      "Connection id must not be empty.",
    );
    await expect(
      adapter.directJump("conn" as ConnectionId, [] as unknown as string, "report.txt"),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      adapter.directJump("conn" as ConnectionId, "bucket", 123 as unknown as string),
    ).rejects.toThrow("Path must be a string.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });
});
