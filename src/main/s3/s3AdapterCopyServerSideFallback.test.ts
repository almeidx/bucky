import { Readable } from "node:stream";
import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter copy server-side fallback", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("falls back to client-side copy when a custom provider rejects server-side copy", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    const body = Readable.from(["{}"]);
    const unsupportedCopy = Object.assign(new Error("CopyObject is not implemented"), {
      Code: "NotImplemented",
    });
    awsMock.send
      .mockRejectedValueOnce(unsupportedCopy)
      .mockResolvedValueOnce({
        Body: body,
        ContentLength: 2,
        ContentType: "application/json",
      })
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "api/meta.json",
      destinationBucket: "bucket",
      destinationKey: "api/meta2.json",
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "CopyObjectCommand",
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta.json",
    });
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: "api/meta2.json",
        Body: body,
        ContentLength: 2,
        ContentType: "application/json",
      }),
    );
  });

  it("reads metadata error details before falling back from unsupported server-side copy", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    const body = Readable.from(["{}"]);
    const unsupportedCopy = Object.assign(new Error("Provider rejected the request"), {
      $metadata: {
        statusCode: 501,
        operation: "CopyObject",
        detail: "Copy object is not implemented",
      },
    });
    awsMock.send
      .mockRejectedValueOnce(unsupportedCopy)
      .mockResolvedValueOnce({
        Body: body,
        ContentLength: 2,
        ContentType: "application/json",
      })
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "api/meta.json",
      destinationBucket: "bucket",
      destinationKey: "api/meta2.json",
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "CopyObjectCommand",
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta.json",
    });
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: "api/meta2.json",
        Body: body,
        ContentLength: 2,
        ContentType: "application/json",
      }),
    );
  });

  it.each([
    ["copy object"],
    ["upload part copy"],
    ["multipart copy"],
    ["part copy"],
    ["x-amz-copy-source"],
    ["copy-source"],
  ])("falls back to client-side copy for unsupported %s errors", async (operationName) => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    const body = Readable.from([operationName]);
    awsMock.send
      .mockRejectedValueOnce(new Error(`${operationName} is not implemented`))
      .mockResolvedValueOnce({
        Body: body,
        ContentLength: operationName.length,
        ContentType: "text/plain",
      })
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "api/source.txt",
      destinationBucket: "bucket",
      destinationKey: "api/destination.txt",
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "CopyObjectCommand",
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/source.txt",
    });
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: "api/destination.txt",
        Body: body,
        ContentLength: operationName.length,
        ContentType: "text/plain",
      }),
    );
  });

  it("fails client-side copy fallback when the provider omits the source body", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "cloudflare-r2",
        endpoint: "https://account.r2.cloudflarestorage.com",
        region: "auto",
      },
    );
    awsMock.send.mockResolvedValueOnce({});

    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "bucket",
        sourceKey: "api/meta.json",
        destinationBucket: "bucket",
        destinationKey: "api/meta2.json",
      }),
    ).rejects.toThrow("Provider did not return an object body for client-side copy.");

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "GetObjectCommand",
    ]);
  });
});
