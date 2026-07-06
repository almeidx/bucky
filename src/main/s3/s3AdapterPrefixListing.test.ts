import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter prefix listing", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("lists prefixes and objects as Bucky rows", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      CommonPrefixes: [{ Prefix: "configs/" }],
      Contents: [
        {
          Key: "manifest.json",
          Size: 12,
          LastModified: new Date("2026-06-05T03:15:00.000Z"),
          ETag: '"d41d8cd98f00b204e9800998ecf8427e"',
          StorageClass: "STANDARD",
        },
      ],
      IsTruncated: false,
    });

    const result = await adapter.listPrefix({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      prefix: "",
    });

    expect(result.rows.map((row) => [row.type, row.key])).toEqual([
      ["prefix", "configs/"],
      ["object", "manifest.json"],
    ]);
  });

  it("uses remembered per-bucket regions for bucket-scoped clients", async () => {
    const adapter = await createAdapter(
      {},
      {
        region: "us-east-1",
        bucketRegions: {
          bucket: "eu-west-1",
        },
      },
    );
    awsMock.send.mockResolvedValueOnce({
      Contents: [],
      IsTruncated: false,
    });

    await adapter.listPrefix({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      prefix: "",
    });

    expect((awsMock.clientConfigs[0] as { region?: string }).region).toBe("eu-west-1");
  });

  it("passes abort signals to prefix list requests", async () => {
    const adapter = await createAdapter();
    const controller = new AbortController();
    awsMock.send.mockResolvedValueOnce({
      CommonPrefixes: [],
      Contents: [],
      IsTruncated: false,
    });

    await adapter.listPrefix(
      {
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: "",
      },
      { abortSignal: controller.signal },
    );

    expect(awsMock.send.mock.calls[0]?.[1]).toEqual({ abortSignal: controller.signal });
  });

  it("records retry counts from provider attempt metadata in failed prefix diagnostics", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockRejectedValueOnce({
      name: "SlowDown",
      message: "retry later",
      $metadata: {
        httpStatusCode: 503,
        requestId: "REQ123",
        attempts: 4,
      },
    });

    await expect(
      adapter.listPrefix({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: "",
      }),
    ).rejects.toEqual(expect.objectContaining({ category: "throttling" }));

    expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "list-prefix",
        providerRequestId: "REQ123",
        retryCount: 3,
      }),
    );
  });

  it("keeps implied prefixes and zero-byte folder markers as distinct rows", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      CommonPrefixes: [{ Prefix: "foo/" }],
      Contents: [
        {
          Key: "foo",
          Size: 4,
        },
        {
          Key: "foo/",
          Size: 0,
        },
      ],
      IsTruncated: false,
    });

    const result = await adapter.listPrefix({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      prefix: "",
    });

    expect(result.rows.map((row) => [row.type, row.key, row.displayName])).toEqual([
      ["prefix", "foo/", "foo"],
      ["object", "foo", "foo"],
      ["folder-marker", "foo/", "foo"],
    ]);
  });
});
