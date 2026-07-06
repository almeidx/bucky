import { Readable } from "node:stream";
import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter client-side copy fallback", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("falls back to client-side copy when custom providers report unsupported tag-copy fields", async () => {
    const adapter = await createCustomProviderAdapter();
    const body = Readable.from(["{}"]);
    const unsupported = Object.assign(
      new Error("A header you provided implies functionality that is not implemented"),
      {
        Code: "NotImplemented",
        Header: "x-amz-tagging-directive",
        Value: "COPY",
      },
    );
    awsMock.send
      .mockRejectedValueOnce(unsupported)
      .mockResolvedValueOnce({
        Body: body,
        ContentLength: 2,
        ContentType: "application/json",
        Metadata: { owner: "ops" },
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
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ TaggingDirective: "COPY" }),
    );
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
        Metadata: { owner: "ops" },
      }),
    );
  });

  it("reads non-enumerable R2 tag-copy errors before streaming the copy", async () => {
    const adapter = await createCustomProviderAdapter();
    const unsupported = new Error(
      "A header you provided implies functionality that is not implemented",
    );
    Object.defineProperties(unsupported, {
      Code: { value: "NotImplemented" },
      Header: { value: "x-amz-tagging-directive" },
      Value: { value: "COPY" },
    });
    const body = Readable.from(["{}"]);
    awsMock.send
      .mockRejectedValueOnce(unsupported)
      .mockResolvedValueOnce({
        Body: body,
        ContentLength: 2,
        ContentType: "application/json",
        Metadata: { owner: "ops" },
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
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ TaggingDirective: "COPY" }),
    );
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
        Metadata: { owner: "ops" },
      }),
    );
  });

  it("ignores unreadable provider error fields while classifying copy failures", async () => {
    const adapter = await createCustomProviderAdapter();
    const unsupported = new Error("CopyObject is not implemented");
    Object.defineProperty(unsupported, "Header", {
      get() {
        throw new Error("Header field unavailable.");
      },
    });
    const body = Readable.from(["{}"]);
    awsMock.send
      .mockRejectedValueOnce(unsupported)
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
});

function createCustomProviderAdapter() {
  return createAdapter(
    {},
    {
      provider: "custom",
      endpoint: "https://objects.example",
      region: "auto",
    },
  );
}
