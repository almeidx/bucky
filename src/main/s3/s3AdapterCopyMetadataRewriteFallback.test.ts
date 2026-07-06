import { Readable } from "node:stream";
import { beforeEach, describe, expect, it } from "vitest";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter client-side metadata rewrite fallback", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("falls back to client-side metadata rewrite when custom providers still reject headerless tag-copy", async () => {
    const adapter = await createCustomProviderAdapter(false);
    const body = Readable.from(["{}"]);
    const unsupported = notImplementedError("x-amz-tagging-directive is not supported");
    const unsupportedHeaderlessCopy = notImplementedError("CopyObject is not implemented");
    awsMock.send
      .mockRejectedValueOnce(unsupported)
      .mockRejectedValueOnce(unsupportedHeaderlessCopy)
      .mockResolvedValueOnce({
        Body: body,
        ContentLength: 2,
        ContentType: "application/json",
        Metadata: { old: "value" },
      })
      .mockResolvedValueOnce({});

    await adapter.rewriteMetadata({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "api/meta.json",
      contentType: "application/manifest+json",
      userMetadata: { owner: "ops" },
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "CopyObjectCommand",
      "CopyObjectCommand",
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ TaggingDirective: "COPY" }),
    );
    expect(awsMock.send.mock.calls[1]?.[0]?.input).not.toHaveProperty("TaggingDirective");
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta.json",
    });
    expect(awsMock.send.mock.calls[3]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta.json",
      Body: body,
      ContentLength: 2,
      ContentType: "application/manifest+json",
      ContentDisposition: undefined,
      ContentEncoding: undefined,
      CacheControl: undefined,
      Metadata: { owner: "ops" },
      StorageClass: undefined,
    });
  });

  it("clears source metadata during client-side metadata rewrite fallback", async () => {
    const adapter = await createCustomProviderAdapter(false);
    const body = Readable.from(["{}"]);
    const unsupported = notImplementedError("x-amz-tagging-directive is not supported");
    const unsupportedHeaderlessCopy = notImplementedError("CopyObject is not implemented");
    awsMock.send
      .mockRejectedValueOnce(unsupported)
      .mockRejectedValueOnce(unsupportedHeaderlessCopy)
      .mockResolvedValueOnce({
        Body: body,
        ContentLength: 2,
        ContentType: "application/json",
        Metadata: { old: "value" },
      })
      .mockResolvedValueOnce({});

    await adapter.rewriteMetadata({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "api/meta.json",
      contentType: "application/manifest+json",
      userMetadata: {},
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "CopyObjectCommand",
      "CopyObjectCommand",
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[3]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta.json",
      Body: body,
      ContentLength: 2,
      ContentType: "application/manifest+json",
      ContentDisposition: undefined,
      ContentEncoding: undefined,
      CacheControl: undefined,
      Metadata: {},
      StorageClass: undefined,
    });
  });
});

function createCustomProviderAdapter(includeRegion = true) {
  return createAdapter(
    {},
    {
      provider: "custom",
      endpoint: "https://objects.example",
      ...(includeRegion ? { region: "auto" } : {}),
    },
  );
}

function notImplementedError(message: string): Error & { Code: string } {
  return Object.assign(new Error(message), { Code: "NotImplemented" });
}
