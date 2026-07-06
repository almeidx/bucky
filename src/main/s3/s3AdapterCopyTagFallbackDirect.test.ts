import { beforeEach, describe, expect, it, vi } from "vitest";
import { awsMock, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

describe("S3Adapter copy tag fallback direct helper", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("falls back directly when a provider reports tag-copy rejection without a request header", async () => {
    const { S3Client } = await import("@aws-sdk/client-s3");
    const { sendCopyObjectWithTaggingFallback } = await import("./s3Adapter.js");
    const fallback = vi.fn<() => Promise<void>>(async () => undefined);
    awsMock.send.mockRejectedValueOnce(
      Object.assign(new Error("TaggingDirective is not supported"), {
        Code: "NotImplemented",
      }),
    );

    await sendCopyObjectWithTaggingFallback({
      client: new S3Client({}),
      input: {
        Bucket: "bucket",
        Key: "api/meta2.json",
        CopySource: "bucket/api/meta.json",
        MetadataDirective: "COPY",
      },
      runSdk: async (fn) => fn(),
      onUnsupportedTaggingDirective: fallback,
    });

    expect(awsMock.send).toHaveBeenCalledOnce();
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("CopyObjectCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).not.toHaveProperty("TaggingDirective");
    expect(fallback).toHaveBeenCalledOnce();
  });

  it("rethrows tag-copy rejection without a request header when no fallback is configured", async () => {
    const { S3Client } = await import("@aws-sdk/client-s3");
    const { sendCopyObjectWithTaggingFallback } = await import("./s3Adapter.js");
    const unsupported = Object.assign(new Error("TaggingDirective is not supported"), {
      Code: "NotImplemented",
    });
    awsMock.send.mockRejectedValueOnce(unsupported);

    await expect(
      sendCopyObjectWithTaggingFallback({
        client: new S3Client({}),
        input: {
          Bucket: "bucket",
          Key: "api/meta2.json",
          CopySource: "bucket/api/meta.json",
          MetadataDirective: "COPY",
        },
        runSdk: async (fn) => fn(),
      }),
    ).rejects.toBe(unsupported);

    expect(awsMock.send).toHaveBeenCalledOnce();
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("CopyObjectCommand");
  });
});
