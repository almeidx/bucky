import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter prefix listing provider rows", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("drops malformed provider list entries without keys or prefixes", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      CommonPrefixes: [{ Prefix: "configs/" }, {}, { Prefix: 123 }],
      Contents: [
        { Key: "manifest.json", Size: 12 },
        {
          Key: "typed.txt",
          Size: "12" as unknown as number,
          ETag: " \t ",
          StorageClass: "\n",
        },
        { Size: 99 },
        { Key: 123, Size: 1 },
      ],
      IsTruncated: false,
    });

    const result = await adapter.listPrefix({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      prefix: "",
    });

    expect(result.loadedCount).toBe(3);
    expect(result.rows.map((row) => row.id)).toEqual([
      "prefix:configs/",
      "object:manifest.json",
      "object:typed.txt",
    ]);
    expect(result.rows.find((row) => row.key === "typed.txt")).toEqual(
      expect.objectContaining({
        size: undefined,
        etag: undefined,
        storageClass: undefined,
      }),
    );
  });

  it("lists provider prefixes when object rows are omitted", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      CommonPrefixes: [{ Prefix: "logs/" }],
      IsTruncated: false,
    });

    const result = await adapter.listPrefix({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      prefix: "",
    });

    expect(result).toEqual(
      expect.objectContaining({
        loadedCount: 1,
        statusMessage: "End of prefix.",
      }),
    );
    expect(result.rows.map((row) => [row.type, row.key])).toEqual([["prefix", "logs/"]]);
  });

  it("hides self-referential folder rows for the current prefix", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      CommonPrefixes: [{ Prefix: "logs/" }, { Prefix: "logs/daily/" }],
      Contents: [
        { Key: "logs/", Size: 0 },
        { Key: "logs/readme.txt", Size: 12 },
      ],
      IsTruncated: false,
    });

    const result = await adapter.listPrefix({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      prefix: "logs/",
    });

    expect(result.rows.map((row) => [row.type, row.key, row.displayName])).toEqual([
      ["prefix", "logs/daily/", "daily"],
      ["object", "logs/readme.txt", "readme.txt"],
    ]);
    expect(result.loadedCount).toBe(2);
  });

  it("keeps list rows when provider timestamps are malformed", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      CommonPrefixes: [],
      Contents: [
        { Key: "bad-string.txt", LastModified: "not-a-date" as unknown as Date },
        { Key: "bad-date.txt", LastModified: new Date(Number.NaN) },
        { Key: "good.txt", LastModified: new Date("2026-06-06T00:00:00.000Z") },
      ],
      IsTruncated: false,
    });

    const result = await adapter.listPrefix({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      prefix: "",
    });

    expect(result.rows.map((row) => [row.key, row.lastModified])).toEqual([
      ["bad-string.txt", undefined],
      ["bad-date.txt", undefined],
      ["good.txt", "2026-06-06T00:00:00.000Z"],
    ]);
  });

  it("normalizes usable provider continuation tokens for prefix listing", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      CommonPrefixes: [],
      Contents: [{ Key: "manifest.json", Size: 12 }],
      IsTruncated: true,
      NextContinuationToken: " next-page ",
    });

    const result = await adapter.listPrefix({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      prefix: "",
    });

    expect(result).toEqual(
      expect.objectContaining({
        continuationToken: "next-page",
        isTruncated: true,
        statusMessage: "More rows available.",
      }),
    );
  });

  it("drops malformed provider continuation metadata for prefix listing", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        CommonPrefixes: [],
        Contents: [{ Key: "token-without-flag.txt", Size: 12 }],
        IsTruncated: "true" as unknown as boolean,
        NextContinuationToken: "next-page",
      })
      .mockResolvedValueOnce({
        CommonPrefixes: [],
        Contents: [{ Key: "flag-without-token.txt", Size: 12 }],
        IsTruncated: true,
        NextContinuationToken: 123,
      });

    const malformedFlag = await adapter.listPrefix({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      prefix: "",
    });
    const malformedToken = await adapter.listPrefix({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      prefix: "",
    });

    expect(malformedFlag).toEqual(
      expect.objectContaining({
        continuationToken: undefined,
        isTruncated: false,
        statusMessage: "End of prefix.",
      }),
    );
    expect(malformedToken).toEqual(
      expect.objectContaining({
        continuationToken: undefined,
        isTruncated: false,
        statusMessage: "Provider did not return a usable continuation token.",
      }),
    );
  });
});
