import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter direct jump S3 URI", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it.each([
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

  it("resolves trailing-slash S3 URI direct jumps as prefixes without object probes", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      CommonPrefixes: [{ Prefix: "folder/reports/" }],
      Contents: [],
      IsTruncated: false,
    });

    const result = await adapter.directJump(
      "conn" as ConnectionId,
      "bucket",
      "s3://archive/folder/",
    );

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "ListObjectsV2Command",
    ]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ Bucket: "archive", Prefix: "folder/" }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        bucket: "archive",
        prefix: "folder/",
        treatedAs: "prefix",
      }),
    );
  });
});
