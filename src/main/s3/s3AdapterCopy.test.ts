import { Readable } from "node:stream";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ConnectionId, ConnectionMetadata, MetadataRewriteInput } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

const R2_CONNECTION: Partial<ConnectionMetadata> = {
  provider: "cloudflare-r2",
  endpoint: "https://account.r2.cloudflarestorage.com",
  region: "auto",
};

const CUSTOM_CONNECTION: Partial<ConnectionMetadata> = {
  provider: "custom",
  endpoint: "https://objects.example",
};

const COPY_REQUEST = {
  connectionId: "conn" as ConnectionId,
  sourceBucket: "bucket",
  sourceKey: "api/meta.json",
  destinationBucket: "bucket",
  destinationKey: "api/meta2.json",
};

function createR2Adapter(
  patch: Partial<ConnectionMetadata> = {},
  options?: { multipartCopyThresholdBytes: number },
) {
  return createAdapter({}, { ...R2_CONNECTION, ...patch }, undefined, options);
}

function createCustomAdapter(patch: Partial<ConnectionMetadata> = {}) {
  return createAdapter({}, { ...CUSTOM_CONNECTION, ...patch });
}

function notImplementedError(message: string, fields: Record<string, string> = {}) {
  return Object.assign(new Error(message), { Code: "NotImplemented", ...fields });
}

function sentCommandNames(): (string | undefined)[] {
  return awsMock.send.mock.calls.map((call) => call[0]?.constructor.name);
}

function sentInput(index: number): Record<string, unknown> {
  return awsMock.send.mock.calls[index]?.[0]?.input;
}

describe("S3Adapter copy", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  describe("server-side copy encoding", () => {
    it("encodes copy metadata operations", async () => {
      const adapter = await createAdapter();
      awsMock.send.mockResolvedValue({});

      await adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "bucket",
        sourceKey: "folder/a b.txt",
        destinationBucket: "dest",
        destinationKey: "copy.txt",
      });
      await adapter.rewriteMetadata({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "manifest.json",
        storageClass: "STANDARD",
        contentType: "application/json",
        contentDisposition: 'attachment; filename="manifest.json"',
        contentEncoding: "gzip",
        cacheControl: "max-age=3600",
        userMetadata: { env: "prod" },
      });

      expect(sentInput(0).CopySource).toBe("bucket/folder/a%20b.txt");
      expect(sentInput(0).TaggingDirective).toBe("COPY");
      expect(sentInput(1).MetadataDirective).toBe("REPLACE");
      expect(sentInput(1).TaggingDirective).toBe("COPY");
      expect(sentInput(1).ContentDisposition).toBe('attachment; filename="manifest.json"');
      expect(sentInput(1).ContentEncoding).toBe("gzip");
      expect(sentInput(1).CacheControl).toBe("max-age=3600");
      expect(sentInput(1).StorageClass).toBe("STANDARD");
    });

    it("normalizes metadata rewrite user metadata keys before SDK copy", async () => {
      const adapter = await createAdapter();
      awsMock.send.mockResolvedValue({});

      await adapter.rewriteMetadata({
        connectionId: " conn " as ConnectionId,
        bucket: " bucket ",
        key: " manifest.json ",
        storageClass: " Standard ",
        contentType: " application/json ",
        contentDisposition: " ",
        contentEncoding: "\tgzip\t",
        cacheControl: " max-age=3600 ",
        userMetadata: { " x-amz-meta-owner ": "ops" },
      });

      expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("CopyObjectCommand");
      expect(sentInput(0)).toEqual(
        expect.objectContaining({
          Bucket: "bucket",
          Key: " manifest.json ",
          CopySource: "bucket/%20manifest.json%20",
          StorageClass: "STANDARD",
          ContentType: "application/json",
          ContentDisposition: undefined,
          ContentEncoding: "gzip",
          CacheControl: "max-age=3600",
        }),
      );
      expect(sentInput(0).Metadata).toEqual({ owner: "ops" });
    });
  });

  describe("metadata rewrite input rejection", () => {
    it.each([
      [
        "duplicate user metadata keys",
        [
          [
            { userMetadata: { "x-amz-meta-owner": "ops", Owner: "platform" } },
            "User metadata keys are case-insensitive and must be unique",
          ],
        ],
      ],
      [
        "archive storage classes",
        [
          [
            { key: "archive.bin", storageClass: "DEEP_ARCHIVE", userMetadata: {} },
            "restored first",
          ],
        ],
      ],
      [
        "malformed metadata maps",
        [
          [
            { userMetadata: ["owner=ops"] as unknown as Record<string, string> },
            "User metadata must be an object.",
          ],
          [
            { userMetadata: { owner: 123 as unknown as string } },
            "User metadata values must be strings.",
          ],
        ],
      ],
      [
        "malformed identity",
        [
          [
            { connectionId: " " as ConnectionId, userMetadata: {} },
            "Connection id must not be empty.",
          ],
          [{ bucket: [] as unknown as string, userMetadata: {} }, "Bucket must be a string."],
          [{ key: "", userMetadata: {} }, "Object key must not be empty."],
        ],
      ],
    ] as [string, [Partial<MetadataRewriteInput>, string][]][])(
      "rejects %s before SDK copy",
      async (_label, cases) => {
        const adapter = await createAdapter();

        for (const [patch, message] of cases) {
          await expect(
            adapter.rewriteMetadata({
              connectionId: "conn" as ConnectionId,
              bucket: "bucket",
              key: "manifest.json",
              userMetadata: {},
              ...patch,
            }),
          ).rejects.toThrow(message);
        }

        expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
        expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
        expect(awsMock.clientConfigs).toEqual([]);
        expect(awsMock.send).not.toHaveBeenCalled();
      },
    );
  });

  describe("Cloudflare R2 client-side copy", () => {
    it("uses client-side object copies for single-part copy and metadata rewrite requests", async () => {
      const adapter = await createR2Adapter();
      const copyBody = Readable.from(["copy"]);
      const rewriteBody = Readable.from(["rewrite"]);
      awsMock.send
        .mockResolvedValueOnce({
          Body: copyBody,
          ContentLength: 4,
          ContentType: "application/json",
          Metadata: { owner: "ops" },
          StorageClass: "STANDARD",
        })
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({
          Body: rewriteBody,
          ContentLength: 7,
          ContentType: "text/plain",
          Metadata: { old: "value" },
        })
        .mockResolvedValueOnce({});

      await adapter.copyObject(COPY_REQUEST);
      await adapter.rewriteMetadata({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "api/meta2.json",
        userMetadata: { owner: "ops" },
      });

      expect(sentCommandNames()).toEqual([
        "GetObjectCommand",
        "PutObjectCommand",
        "GetObjectCommand",
        "PutObjectCommand",
      ]);
      expect(sentInput(0)).toEqual({ Bucket: "bucket", Key: "api/meta.json" });
      expect(sentInput(1)).toEqual(
        expect.objectContaining({
          Bucket: "bucket",
          Key: "api/meta2.json",
          Body: copyBody,
          ContentLength: 4,
          ContentType: "application/json",
          Metadata: { owner: "ops" },
          StorageClass: "STANDARD",
        }),
      );
      expect(sentInput(2)).toEqual({ Bucket: "bucket", Key: "api/meta2.json" });
      expect(sentInput(3)).toEqual(
        expect.objectContaining({
          Bucket: "bucket",
          Key: "api/meta2.json",
          Body: rewriteBody,
          ContentLength: 7,
          ContentType: "text/plain",
          Metadata: { owner: "ops" },
        }),
      );
    });

    it("uses client-side metadata rewrite", async () => {
      const adapter = await createR2Adapter();
      const body = Readable.from(["{}"]);
      awsMock.send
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
        contentEncoding: "br",
        cacheControl: "max-age=120",
        storageClass: "STANDARD",
        userMetadata: { owner: "ops" },
      });

      expect(sentCommandNames()).toEqual(["GetObjectCommand", "PutObjectCommand"]);
      expect(sentInput(0)).toEqual({ Bucket: "bucket", Key: "api/meta.json" });
      expect(sentInput(1)).toEqual({
        Bucket: "bucket",
        Key: "api/meta.json",
        Body: body,
        ContentLength: 2,
        ContentType: "application/manifest+json",
        ContentDisposition: undefined,
        ContentEncoding: "br",
        CacheControl: "max-age=120",
        Metadata: { owner: "ops" },
        StorageClass: "STANDARD",
      });
    });

    it("preserves source headers", async () => {
      const adapter = await createR2Adapter();
      const body = Readable.from(["{}"]);
      awsMock.send
        .mockResolvedValueOnce({
          Body: body,
          ContentLength: 2,
          ContentType: "application/json",
          ContentDisposition: "inline",
          ContentEncoding: "gzip",
          CacheControl: "max-age=60",
          Metadata: { owner: "ops" },
          StorageClass: "STANDARD",
        })
        .mockResolvedValueOnce({});

      await adapter.copyObject(COPY_REQUEST);

      expect(sentCommandNames()).toEqual(["GetObjectCommand", "PutObjectCommand"]);
      expect(sentInput(0)).toEqual({ Bucket: "bucket", Key: "api/meta.json" });
      expect(sentInput(1)).toEqual({
        Bucket: "bucket",
        Key: "api/meta2.json",
        Body: body,
        ContentLength: 2,
        ContentType: "application/json",
        ContentDisposition: "inline",
        ContentEncoding: "gzip",
        CacheControl: "max-age=60",
        Metadata: { owner: "ops" },
        StorageClass: "STANDARD",
      });
    });

    it("drops malformed source headers", async () => {
      const adapter = await createR2Adapter();
      const body = Readable.from(["{}"]);
      awsMock.send
        .mockResolvedValueOnce({
          Body: body,
          ContentLength: -1,
          ContentType: "  ",
          ContentDisposition: 123,
          ContentEncoding: "",
          CacheControl: ["max-age=60"],
          Metadata: { " owner ": "ops", OWNER: "duplicate", blank: "", bad: 12 },
          StorageClass: "  ",
        })
        .mockResolvedValueOnce({});

      await adapter.copyObject(COPY_REQUEST);

      expect(sentCommandNames()).toEqual(["GetObjectCommand", "PutObjectCommand"]);
      expect(sentInput(1)).toEqual({
        Bucket: "bucket",
        Key: "api/meta2.json",
        Body: body,
        ContentLength: undefined,
        ContentType: undefined,
        ContentDisposition: undefined,
        ContentEncoding: undefined,
        CacheControl: undefined,
        Metadata: { owner: "ops", blank: "" },
        StorageClass: undefined,
      });
    });

    it("streams copies with an empty metadata map when source metadata is absent", async () => {
      const adapter = await createR2Adapter();
      const body = Readable.from(["{}"]);
      awsMock.send
        .mockResolvedValueOnce({
          Body: body,
          ContentLength: 2,
          ContentType: "application/json",
        })
        .mockResolvedValueOnce({});

      await adapter.copyObject({ ...COPY_REQUEST, size: 2 });

      expect(sentCommandNames()).toEqual(["GetObjectCommand", "PutObjectCommand"]);
      expect(sentInput(1)).toEqual(
        expect.objectContaining({
          Bucket: "bucket",
          Key: "api/meta2.json",
          Body: body,
          ContentLength: 2,
          ContentType: "application/json",
          Metadata: {},
          StorageClass: undefined,
        }),
      );
    });

    it("reuses one effective-region client for cross-bucket client-side copies", async () => {
      const adapter = await createR2Adapter({ bucketRegions: { source: "auto", dest: "auto" } });
      const body = Readable.from(["{}"]);
      awsMock.send
        .mockResolvedValueOnce({
          Body: body,
          ContentLength: 2,
          ContentType: "application/json",
        })
        .mockResolvedValueOnce({});

      await adapter.copyObject({
        ...COPY_REQUEST,
        sourceBucket: "source",
        destinationBucket: "dest",
      });

      expect(sentCommandNames()).toEqual(["GetObjectCommand", "PutObjectCommand"]);
      expect(sentInput(0)).toEqual({ Bucket: "source", Key: "api/meta.json" });
      expect(sentInput(1)).toEqual(
        expect.objectContaining({
          Bucket: "dest",
          Key: "api/meta2.json",
          Body: body,
          ContentLength: 2,
          ContentType: "application/json",
        }),
      );
      expect(awsMock.clientConfigs).toHaveLength(1);
      expect(awsMock.sendClientConfigs).toHaveLength(2);
      expect(awsMock.sendClientConfigs[0]).toBe(awsMock.clientConfigs[0]);
      expect(awsMock.sendClientConfigs[1]).toBe(awsMock.clientConfigs[0]);
    });

    it("streams copies even when the size crosses the multipart threshold", async () => {
      const adapter = await createR2Adapter({}, { multipartCopyThresholdBytes: 1 });
      const body = Readable.from(["{}"]);
      awsMock.send
        .mockResolvedValueOnce({
          Body: body,
          ContentLength: 2,
          ContentType: "application/json",
          Metadata: { owner: "ops" },
        })
        .mockResolvedValueOnce({});

      await adapter.copyObject({ ...COPY_REQUEST, size: 2 });

      expect(sentCommandNames()).toEqual(["GetObjectCommand", "PutObjectCommand"]);
      expect(sentInput(0)).toEqual({ Bucket: "bucket", Key: "api/meta.json" });
      expect(sentInput(1)).toEqual(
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

    it("fails client-side copy fallback when the provider omits the source body", async () => {
      const adapter = await createR2Adapter();
      awsMock.send.mockResolvedValueOnce({});

      await expect(adapter.copyObject(COPY_REQUEST)).rejects.toThrow(
        "Provider did not return an object body for client-side copy.",
      );

      expect(sentCommandNames()).toEqual(["GetObjectCommand"]);
    });

    it("derives R2 tag-copy capabilities from custom Cloudflare R2 endpoints", async () => {
      const adapter = await createCustomAdapter({
        endpoint: "https://account.eu.r2.cloudflarestorage.com",
        region: "auto",
      });
      const body = Readable.from(["{}"]);
      awsMock.send
        .mockResolvedValueOnce({
          Body: body,
          ContentLength: 2,
          ContentType: "application/json",
          Metadata: { owner: "ops" },
        })
        .mockResolvedValueOnce({});

      await adapter.copyObject(COPY_REQUEST);
      await expect(
        adapter.getTags("conn" as ConnectionId, "bucket", "api/meta2.json"),
      ).rejects.toThrow("Object tags are not supported by this provider.");

      expect(sentCommandNames()).toEqual(["GetObjectCommand", "PutObjectCommand"]);
      expect(sentInput(0)).toEqual({ Bucket: "bucket", Key: "api/meta.json" });
      expect(sentInput(1)).toEqual(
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
  });

  describe("client-side copy fallback", () => {
    it.each([
      [
        "enumerable tag-copy fields",
        () =>
          notImplementedError(
            "A header you provided implies functionality that is not implemented",
            { Header: "x-amz-tagging-directive", Value: "COPY" },
          ),
      ],
      [
        "non-enumerable tag-copy fields",
        () => {
          const unsupported = new Error(
            "A header you provided implies functionality that is not implemented",
          );
          Object.defineProperties(unsupported, {
            Code: { value: "NotImplemented" },
            Header: { value: "x-amz-tagging-directive" },
            Value: { value: "COPY" },
          });
          return unsupported;
        },
      ],
      [
        "unreadable tag-copy fields",
        () => {
          const unsupported = new Error("CopyObject is not implemented");
          Object.defineProperty(unsupported, "Header", {
            get() {
              throw new Error("Header field unavailable.");
            },
          });
          return unsupported;
        },
      ],
    ])("falls back to client-side copy for %s", async (_label, createError) => {
      const adapter = await createCustomAdapter({ region: "auto" });
      const body = Readable.from(["{}"]);
      awsMock.send
        .mockRejectedValueOnce(createError())
        .mockResolvedValueOnce({
          Body: body,
          ContentLength: 2,
          ContentType: "application/json",
          Metadata: { owner: "ops" },
        })
        .mockResolvedValueOnce({});

      await adapter.copyObject(COPY_REQUEST);

      expect(sentCommandNames()).toEqual([
        "CopyObjectCommand",
        "GetObjectCommand",
        "PutObjectCommand",
      ]);
      expect(sentInput(0)).toEqual(expect.objectContaining({ TaggingDirective: "COPY" }));
      expect(sentInput(1)).toEqual({ Bucket: "bucket", Key: "api/meta.json" });
      expect(sentInput(2)).toEqual(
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

    it.each([
      ["preserved user metadata", { owner: "ops" }],
      ["cleared source metadata", {}],
    ])(
      "falls back to client-side metadata rewrite with %s when headerless tag-copy is rejected",
      async (_label, userMetadata) => {
        const adapter = await createCustomAdapter();
        const body = Readable.from(["{}"]);
        awsMock.send
          .mockRejectedValueOnce(notImplementedError("x-amz-tagging-directive is not supported"))
          .mockRejectedValueOnce(notImplementedError("CopyObject is not implemented"))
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
          userMetadata,
        });

        expect(sentCommandNames()).toEqual([
          "CopyObjectCommand",
          "CopyObjectCommand",
          "GetObjectCommand",
          "PutObjectCommand",
        ]);
        expect(sentInput(0)).toEqual(expect.objectContaining({ TaggingDirective: "COPY" }));
        expect(sentInput(1)).not.toHaveProperty("TaggingDirective");
        expect(sentInput(2)).toEqual({ Bucket: "bucket", Key: "api/meta.json" });
        expect(sentInput(3)).toEqual({
          Bucket: "bucket",
          Key: "api/meta.json",
          Body: body,
          ContentLength: 2,
          ContentType: "application/manifest+json",
          ContentDisposition: undefined,
          ContentEncoding: undefined,
          CacheControl: undefined,
          Metadata: userMetadata,
          StorageClass: undefined,
        });
      },
    );

    it("falls back to client-side copy when a custom provider rejects server-side copy", async () => {
      const adapter = await createCustomAdapter();
      const body = Readable.from(["{}"]);
      awsMock.send
        .mockRejectedValueOnce(notImplementedError("CopyObject is not implemented"))
        .mockResolvedValueOnce({
          Body: body,
          ContentLength: 2,
          ContentType: "application/json",
        })
        .mockResolvedValueOnce({});

      await adapter.copyObject(COPY_REQUEST);

      expect(sentCommandNames()).toEqual([
        "CopyObjectCommand",
        "GetObjectCommand",
        "PutObjectCommand",
      ]);
      expect(sentInput(1)).toEqual({ Bucket: "bucket", Key: "api/meta.json" });
      expect(sentInput(2)).toEqual(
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
      const adapter = await createCustomAdapter();
      const body = Readable.from(["{}"]);
      awsMock.send
        .mockRejectedValueOnce(
          Object.assign(new Error("Provider rejected the request"), {
            $metadata: {
              statusCode: 501,
              operation: "CopyObject",
              detail: "Copy object is not implemented",
            },
          }),
        )
        .mockResolvedValueOnce({
          Body: body,
          ContentLength: 2,
          ContentType: "application/json",
        })
        .mockResolvedValueOnce({});

      await adapter.copyObject(COPY_REQUEST);

      expect(sentCommandNames()).toEqual([
        "CopyObjectCommand",
        "GetObjectCommand",
        "PutObjectCommand",
      ]);
      expect(sentInput(1)).toEqual({ Bucket: "bucket", Key: "api/meta.json" });
      expect(sentInput(2)).toEqual(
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
      const adapter = await createCustomAdapter();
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
        ...COPY_REQUEST,
        sourceKey: "api/source.txt",
        destinationKey: "api/destination.txt",
      });

      expect(sentCommandNames()).toEqual([
        "CopyObjectCommand",
        "GetObjectCommand",
        "PutObjectCommand",
      ]);
      expect(sentInput(1)).toEqual({ Bucket: "bucket", Key: "api/source.txt" });
      expect(sentInput(2)).toEqual(
        expect.objectContaining({
          Bucket: "bucket",
          Key: "api/destination.txt",
          Body: body,
          ContentLength: operationName.length,
          ContentType: "text/plain",
        }),
      );
    });
  });

  describe("tag-copy fallback", () => {
    it("retries copy without tag preservation when a custom endpoint rejects tag-copy headers", async () => {
      const adapter = await createCustomAdapter();
      awsMock.send
        .mockRejectedValueOnce(notImplementedError("x-amz-tagging-directive is not supported"))
        .mockResolvedValueOnce({});

      await adapter.copyObject(COPY_REQUEST);

      expect(awsMock.send).toHaveBeenCalledTimes(2);
      expect(sentInput(0)).toEqual(expect.objectContaining({ TaggingDirective: "COPY" }));
      expect(awsMock.send.mock.calls[1]?.[0]?.constructor.name).toBe("CopyObjectCommand");
      expect(sentInput(1)).toEqual(
        expect.objectContaining({
          Bucket: "bucket",
          Key: "api/meta2.json",
          CopySource: "bucket/api/meta.json",
          MetadataDirective: "COPY",
        }),
      );
      expect(sentInput(1)).not.toHaveProperty("TaggingDirective");
    });

    it("falls back to client-side copy when a custom endpoint still rejects headerless tag-copy", async () => {
      const adapter = await createCustomAdapter();
      const body = Readable.from(["hello"]);
      awsMock.send
        .mockRejectedValueOnce(notImplementedError("x-amz-tagging-directive is not supported"))
        .mockRejectedValueOnce(notImplementedError("CopyObject is not implemented"))
        .mockResolvedValueOnce({
          Body: body,
          ContentLength: 5,
          ContentType: "text/plain",
          Metadata: { env: "test" },
        })
        .mockResolvedValueOnce({});

      await adapter.copyObject({
        ...COPY_REQUEST,
        sourceBucket: "source",
        sourceKey: "api/meta.txt",
        destinationBucket: "dest",
        destinationKey: "api/meta2.txt",
      });

      expect(sentCommandNames()).toEqual([
        "CopyObjectCommand",
        "CopyObjectCommand",
        "GetObjectCommand",
        "PutObjectCommand",
      ]);
      expect(sentInput(0)).toEqual(expect.objectContaining({ TaggingDirective: "COPY" }));
      expect(sentInput(1)).not.toHaveProperty("TaggingDirective");
      expect(sentInput(2)).toEqual({ Bucket: "source", Key: "api/meta.txt" });
      expect(sentInput(3)).toEqual(
        expect.objectContaining({
          Bucket: "dest",
          Key: "api/meta2.txt",
          Body: body,
          ContentLength: 5,
          ContentType: "text/plain",
          Metadata: { env: "test" },
        }),
      );
    });

    it("falls back to client-side copy when the tag-copy retry returns generic unsupported copy", async () => {
      const adapter = await createCustomAdapter();
      const body = Readable.from(["{}"]);
      awsMock.send
        .mockRejectedValueOnce(notImplementedError("x-amz-tagging-directive is not supported"))
        .mockRejectedValueOnce(notImplementedError("CopyObject is not implemented"))
        .mockResolvedValueOnce({
          Body: body,
          ContentLength: 2,
          ContentType: "application/json",
          Metadata: { owner: "ops" },
        })
        .mockResolvedValueOnce({});

      await adapter.copyObject(COPY_REQUEST);

      expect(sentCommandNames()).toEqual([
        "CopyObjectCommand",
        "CopyObjectCommand",
        "GetObjectCommand",
        "PutObjectCommand",
      ]);
      expect(sentInput(2)).toEqual({ Bucket: "bucket", Key: "api/meta.json" });
      expect(sentInput(3)).toEqual(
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

    it("surfaces headerless copy retry failures unrelated to tag-copy support", async () => {
      const adapter = await createCustomAdapter();
      awsMock.send
        .mockRejectedValueOnce(notImplementedError("x-amz-tagging-directive is not supported"))
        .mockRejectedValueOnce(new Error("Access denied"));

      await expect(
        adapter.copyObject({
          ...COPY_REQUEST,
          sourceBucket: "source",
          sourceKey: "api/meta.txt",
          destinationBucket: "dest",
          destinationKey: "api/meta2.txt",
        }),
      ).rejects.toThrow("Access denied");

      expect(sentCommandNames()).toEqual(["CopyObjectCommand", "CopyObjectCommand"]);
    });

    it("does not retry copy failures that are unrelated to tag-copy support", async () => {
      const adapter = await createCustomAdapter();
      awsMock.send.mockRejectedValueOnce(new Error("Access denied"));

      await expect(adapter.copyObject(COPY_REQUEST)).rejects.toThrow("Access denied");

      expect(awsMock.send).toHaveBeenCalledTimes(1);
    });

    it("keeps tag-copy directives for custom endpoints that are blank or unparseable", async () => {
      const blankEndpointAdapter = await createCustomAdapter({ endpoint: " " });
      const malformedEndpointAdapter = await createCustomAdapter({ endpoint: "::::" });
      awsMock.send.mockResolvedValue({});

      for (const adapter of [blankEndpointAdapter, malformedEndpointAdapter]) {
        await adapter.copyObject(COPY_REQUEST);
      }

      expect(sentInput(0)).toEqual(expect.objectContaining({ TaggingDirective: "COPY" }));
      expect(sentInput(1)).toEqual(expect.objectContaining({ TaggingDirective: "COPY" }));
    });

    it("falls back directly when a provider reports tag-copy rejection without a request header", async () => {
      const { S3Client } = await import("@aws-sdk/client-s3");
      const { sendCopyObjectWithTaggingFallback } = await import("./s3CopyFallback.js");
      const fallback = vi.fn<() => Promise<void>>(async () => undefined);
      awsMock.send.mockRejectedValueOnce(notImplementedError("TaggingDirective is not supported"));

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
      expect(sentInput(0)).not.toHaveProperty("TaggingDirective");
      expect(fallback).toHaveBeenCalledOnce();
    });

    it("rethrows tag-copy rejection without a request header when no fallback is configured", async () => {
      const { S3Client } = await import("@aws-sdk/client-s3");
      const { sendCopyObjectWithTaggingFallback } = await import("./s3CopyFallback.js");
      const unsupported = notImplementedError("TaggingDirective is not supported");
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
});
