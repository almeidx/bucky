/* oxlint-disable vitest/require-mock-type-parameters */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ConfigStore } from "./configStore.js";
import type { Logger } from "./logger.js";
import type { SecretStore } from "./secretStore.js";
import type { S3AdapterOptions } from "./s3Adapter.js";
import { sendCopyObjectWithTaggingFallback } from "./s3Adapter.js";
import {
  DEFAULT_PRESIGN_SECONDS,
  DEFAULT_PREVIEW_BYTE_LIMIT,
  DEFAULT_PREVIEW_TIMEOUT_MS,
  APP_VERSION,
} from "../shared/constants.js";
import { connectionConcurrency } from "../shared/model.js";
import type {
  ConnectionId,
  ConnectionMetadata,
  ListPrefixInput,
  PresignRequest,
  PreviewRequest,
  SecretPayload,
} from "../shared/types.js";

const awsMock = vi.hoisted(() => ({
  clientConfigs: [] as unknown[],
  sendClientConfigs: [] as unknown[],
  send: vi.fn(),
  signedUrl: vi.fn(),
}));

const httpHandlerMock = vi.hoisted(() => ({
  configs: [] as unknown[],
}));

const proxyAgentMock = vi.hoisted(() => ({
  configs: [] as unknown[],
}));

const previewCodecMock = vi.hoisted(() => ({
  detect: vi.fn(),
  decode: vi.fn(),
}));

vi.mock("@aws-sdk/client-s3", () => {
  class Command {
    readonly input: unknown;
    constructor(input: unknown) {
      this.input = input;
    }
  }
  class S3Client {
    readonly config: unknown;
    constructor(config: unknown) {
      this.config = config;
      awsMock.clientConfigs.push(config);
    }
    send(command: unknown, options?: unknown) {
      awsMock.sendClientConfigs.push(this.config);
      return awsMock.send(command, options);
    }
  }
  class CreateMultipartUploadCommand extends Command {}
  class UploadPartCopyCommand extends Command {}
  class CompleteMultipartUploadCommand extends Command {}
  class AbortMultipartUploadCommand extends Command {}
  class ListBucketsCommand extends Command {}
  class HeadBucketCommand extends Command {}
  class DeleteBucketCommand extends Command {}
  class ListObjectsV2Command extends Command {}
  class HeadObjectCommand extends Command {}
  class GetBucketVersioningCommand extends Command {}
  class GetObjectTaggingCommand extends Command {}
  class PutObjectTaggingCommand extends Command {}
  class DeleteObjectTaggingCommand extends Command {}
  class GetObjectCommand extends Command {}
  class DeleteObjectsCommand extends Command {}
  class CopyObjectCommand extends Command {}
  class PutObjectCommand extends Command {}
  const StorageClass = {
    DEEP_ARCHIVE: "DEEP_ARCHIVE",
    EXPRESS_ONEZONE: "EXPRESS_ONEZONE",
    FSX_ONTAP: "FSX_ONTAP",
    FSX_OPENZFS: "FSX_OPENZFS",
    GLACIER: "GLACIER",
    GLACIER_IR: "GLACIER_IR",
    INTELLIGENT_TIERING: "INTELLIGENT_TIERING",
    ONEZONE_IA: "ONEZONE_IA",
    OUTPOSTS: "OUTPOSTS",
    REDUCED_REDUNDANCY: "REDUCED_REDUNDANCY",
    SNOW: "SNOW",
    STANDARD: "STANDARD",
    STANDARD_IA: "STANDARD_IA",
  };
  return {
    S3Client,
    CreateMultipartUploadCommand,
    UploadPartCopyCommand,
    CompleteMultipartUploadCommand,
    AbortMultipartUploadCommand,
    ListBucketsCommand,
    HeadBucketCommand,
    DeleteBucketCommand,
    ListObjectsV2Command,
    HeadObjectCommand,
    GetBucketVersioningCommand,
    GetObjectTaggingCommand,
    PutObjectTaggingCommand,
    DeleteObjectTaggingCommand,
    GetObjectCommand,
    DeleteObjectsCommand,
    CopyObjectCommand,
    PutObjectCommand,
    StorageClass,
  };
});

vi.mock("@smithy/node-http-handler", () => {
  class NodeHttpHandler {
    readonly config: unknown;
    constructor(config: unknown) {
      this.config = config;
      httpHandlerMock.configs.push(config);
    }
  }
  return { NodeHttpHandler };
});

vi.mock("proxy-agent", () => {
  class ProxyAgent {
    readonly options: unknown;
    constructor(options: unknown) {
      this.options = options;
      proxyAgentMock.configs.push(options);
    }
  }
  return { ProxyAgent };
});

vi.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: awsMock.signedUrl,
}));

vi.mock("chardet", () => ({
  detect: previewCodecMock.detect,
}));

vi.mock("iconv-lite", () => ({
  decode: previewCodecMock.decode,
}));

describe("S3Adapter", () => {
  beforeEach(() => {
    awsMock.clientConfigs.length = 0;
    awsMock.sendClientConfigs.length = 0;
    awsMock.send.mockReset();
    awsMock.signedUrl.mockReset();
    httpHandlerMock.configs.length = 0;
    proxyAgentMock.configs.length = 0;
    previewCodecMock.detect.mockReset();
    previewCodecMock.decode.mockReset();
    previewCodecMock.detect.mockImplementation(() => undefined);
    previewCodecMock.decode.mockImplementation((bytes: Buffer, encoding: BufferEncoding) =>
      bytes.toString(encoding),
    );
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

  it("normalizes prefix list identity before provider reads", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      CommonPrefixes: [{ Prefix: " folder/child/" }],
      Contents: [{ Key: " folder/object.txt", Size: 12 }],
      IsTruncated: false,
    });

    const result = await adapter.listPrefix({
      connectionId: " conn " as ConnectionId,
      bucket: " bucket ",
      prefix: " folder/",
      continuationToken: " token ",
    });

    expect(result).toEqual(
      expect.objectContaining({
        bucket: "bucket",
        prefix: " folder/",
        loadedCount: 2,
      }),
    );
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("ListObjectsV2Command");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Prefix: " folder/",
        ContinuationToken: "token",
      }),
    );
    expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId: "conn",
        bucket: "bucket",
        message: expect.stringContaining("bucket/"),
      }),
    );
  });

  it("rejects malformed prefix list identity before provider reads", async () => {
    const adapter = await createAdapter();

    await expect(adapter.listPrefix(null as unknown as ListPrefixInput)).rejects.toThrow(
      "Prefix list input must be an object.",
    );
    await expect(
      adapter.listPrefix({
        connectionId: " ",
        bucket: "bucket",
        prefix: "",
      } as ListPrefixInput),
    ).rejects.toThrow("Connection id must not be empty.");
    await expect(
      adapter.listPrefix({
        connectionId: "conn" as ConnectionId,
        bucket: [],
        prefix: "",
      } as unknown as ListPrefixInput),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      adapter.listPrefix({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: 123,
      } as unknown as ListPrefixInput),
    ).rejects.toThrow("Prefix must be a string.");
    await expect(
      adapter.listPrefix({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: "",
        continuationToken: " ",
      } as ListPrefixInput),
    ).rejects.toThrow("Continuation token must be a non-empty string.");
    await expect(
      adapter.listPrefix({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: "",
        continuationToken: 123,
      } as unknown as ListPrefixInput),
    ).rejects.toThrow("Continuation token must be a non-empty string.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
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

  it("lists discovered buckets and validates missing pinned buckets", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: ["visible", "manual"] });
    awsMock.send
      .mockResolvedValueOnce({
        Buckets: [
          { Name: "visible", CreationDate: new Date("2026-06-01T00:00:00.000Z") },
          { Name: "invalid-date", CreationDate: new Date(Number.NaN) },
          { Name: "string-date", CreationDate: "not-a-date" as unknown as Date },
          { Name: 123 },
        ],
      })
      .mockResolvedValueOnce({});

    const result = await adapter.listBuckets("conn" as ConnectionId);

    expect(result).toEqual([
      {
        name: "visible",
        status: "verified",
        creationDate: "2026-06-01T00:00:00.000Z",
        manuallyPinned: false,
      },
      {
        name: "invalid-date",
        status: "verified",
        creationDate: undefined,
        manuallyPinned: false,
      },
      {
        name: "string-date",
        status: "verified",
        creationDate: undefined,
        manuallyPinned: false,
      },
      {
        name: "manual",
        status: "verified",
        manuallyPinned: true,
      },
    ]);
    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "ListBucketsCommand",
      "HeadBucketCommand",
    ]);
  });

  it("normalizes bucket list connection ids before provider reads", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: [] });
    awsMock.send.mockResolvedValueOnce({ Buckets: [{ Name: "visible" }] });

    const result = await adapter.listBuckets(" conn " as ConnectionId);

    expect(result).toEqual([
      {
        name: "visible",
        status: "verified",
        creationDate: undefined,
        manuallyPinned: false,
      },
    ]);
    expect(adapter.configStoreMock.findConnection).toHaveBeenCalledWith("conn");
    expect(adapter.secretStoreMock.loadSecret).toHaveBeenCalledWith(
      expect.objectContaining({ id: "conn" }),
    );
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("ListBucketsCommand");
  });

  it("rejects malformed bucket list connection ids before provider reads", async () => {
    const adapter = await createAdapter();

    await expect(adapter.listBuckets(" " as ConnectionId)).rejects.toThrow(
      "Connection id must not be empty.",
    );

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("validates manually pinned buckets when bucket discovery is denied", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: ["manual"] });
    awsMock.send
      .mockRejectedValueOnce({ name: "AccessDenied", message: "ListBuckets denied" })
      .mockResolvedValueOnce({});

    const result = await adapter.listBuckets("conn" as ConnectionId);

    expect(result).toEqual([
      {
        name: "manual",
        status: "verified",
        manuallyPinned: true,
      },
    ]);
  });

  it("uses remembered bucket regions for manually pinned bucket validation", async () => {
    const adapter = await createAdapter(
      {},
      {
        region: "us-east-1",
        pinnedBuckets: ["manual"],
        bucketRegions: {
          manual: "eu-west-1",
        },
      },
    );
    awsMock.send.mockResolvedValueOnce({ Buckets: [] }).mockResolvedValueOnce({});

    const result = await adapter.listBuckets("conn" as ConnectionId);

    expect(result).toEqual([
      {
        name: "manual",
        status: "verified",
        manuallyPinned: true,
      },
    ]);
    expect(awsMock.clientConfigs).toEqual([
      expect.objectContaining({ region: "us-east-1" }),
      expect.objectContaining({ region: "eu-west-1" }),
    ]);
    expect(awsMock.sendClientConfigs).toEqual([
      expect.objectContaining({ region: "us-east-1" }),
      expect.objectContaining({ region: "eu-west-1" }),
    ]);
  });

  it("does not fall back to pinned buckets when bucket discovery fails from signature errors", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: ["manual"] });
    awsMock.send.mockRejectedValueOnce({
      name: "SignatureDoesNotMatch",
      message: "The request signature did not match.",
      $metadata: { httpStatusCode: 403, requestId: "REQ-SIG" },
    });

    await expect(adapter.listBuckets("conn" as ConnectionId)).rejects.toEqual(
      expect.objectContaining({
        name: "SignatureDoesNotMatch",
        message: "The request signature did not match.",
      }),
    );

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "ListBucketsCommand",
    ]);
  });

  it("uses remembered bucket regions for explicit head bucket validation", async () => {
    const adapter = await createAdapter(
      {},
      {
        region: "us-east-1",
        bucketRegions: {
          manual: "eu-west-1",
        },
      },
    );
    awsMock.send.mockResolvedValueOnce({});

    await adapter.headBucket("conn" as ConnectionId, "manual");

    expect(awsMock.clientConfigs).toEqual([expect.objectContaining({ region: "eu-west-1" })]);
    expect(awsMock.sendClientConfigs).toEqual([expect.objectContaining({ region: "eu-west-1" })]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({ Bucket: "manual" });
  });

  it("normalizes explicit head bucket identity before provider reads", async () => {
    const adapter = await createAdapter(
      {},
      {
        region: "us-east-1",
        bucketRegions: {
          manual: "eu-west-1",
        },
      },
    );
    awsMock.send.mockResolvedValueOnce({});

    await adapter.headBucket(" conn " as ConnectionId, " manual ");

    expect(awsMock.clientConfigs).toEqual([expect.objectContaining({ region: "eu-west-1" })]);
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("HeadBucketCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({ Bucket: "manual" });
  });

  it("rejects malformed explicit head bucket identity before provider reads", async () => {
    const adapter = await createAdapter();

    await expect(adapter.headBucket(" " as ConnectionId, "manual")).rejects.toThrow(
      "Connection id must not be empty.",
    );
    await expect(
      adapter.headBucket("conn" as ConnectionId, {} as unknown as string),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(adapter.headBucket("conn" as ConnectionId, " ")).rejects.toThrow(
      "Bucket must not be empty.",
    );

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("deletes buckets through the provider with normalized identity", async () => {
    const adapter = await createAdapter(
      {},
      {
        region: "us-east-1",
        bucketRegions: {
          archive: "eu-west-1",
        },
      },
    );
    awsMock.send.mockResolvedValueOnce({});

    await adapter.deleteBucket(" conn " as ConnectionId, " archive ");

    expect(awsMock.clientConfigs).toEqual([expect.objectContaining({ region: "eu-west-1" })]);
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("DeleteBucketCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({ Bucket: "archive" });
    expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId: "conn",
        bucket: "archive",
        operation: "delete-bucket",
        message: "Deleted bucket archive.",
      }),
    );
  });

  it("records provider diagnostics when bucket deletion fails", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockRejectedValueOnce({
      name: "AccessDenied",
      message: "denied",
      $metadata: {
        httpStatusCode: 403,
        requestId: "REQ-DELETE",
        attempts: 2,
      },
    });

    await expect(adapter.deleteBucket("conn" as ConnectionId, "archive")).rejects.toEqual(
      expect.objectContaining({
        category: "access-denied",
        httpStatus: 403,
        providerRequestId: "REQ-DELETE",
        retryCount: 1,
      }),
    );

    expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId: "conn",
        bucket: "archive",
        operation: "delete-bucket",
        endpoint: "http://127.0.0.1:9000",
        region: "us-east-1",
        httpStatus: 403,
        providerRequestId: "REQ-DELETE",
        retryCount: 1,
        raw: expect.stringContaining("AccessDenied"),
      }),
    );
  });

  it("rejects malformed delete bucket identity before provider writes", async () => {
    const adapter = await createAdapter();

    await expect(adapter.deleteBucket(" " as ConnectionId, "archive")).rejects.toThrow(
      "Connection id must not be empty.",
    );
    await expect(
      adapter.deleteBucket("conn" as ConnectionId, {} as unknown as string),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(adapter.deleteBucket("conn" as ConnectionId, " ")).rejects.toThrow(
      "Bucket must not be empty.",
    );

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("validates manually pinned buckets with a minimal list when HeadBucket is denied", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: ["manual"] });
    awsMock.send
      .mockResolvedValueOnce({ Buckets: [] })
      .mockRejectedValueOnce({ name: "AccessDenied", message: "HeadBucket denied" })
      .mockResolvedValueOnce({ Contents: [], IsTruncated: false });

    const result = await adapter.listBuckets("conn" as ConnectionId);

    expect(result).toEqual([
      {
        name: "manual",
        status: "verified",
        manuallyPinned: true,
      },
    ]);
    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "ListBucketsCommand",
      "HeadBucketCommand",
      "ListObjectsV2Command",
    ]);
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual({
      Bucket: "manual",
      Prefix: "",
      Delimiter: "/",
      MaxKeys: 1,
    });
  });

  it("keeps unreachable manually pinned buckets unverified", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: ["manual"] });
    awsMock.send
      .mockResolvedValueOnce({ Buckets: [] })
      .mockRejectedValueOnce({ name: "NoSuchBucket", message: "missing bucket" })
      .mockRejectedValueOnce({ name: "NoSuchBucket", message: "missing bucket" });

    const result = await adapter.listBuckets("conn" as ConnectionId);

    expect(result).toEqual([
      {
        name: "manual",
        status: "unverified",
        manuallyPinned: true,
      },
    ]);
  });

  it("marks an unverified connection verified after a successful prefix list", async () => {
    const adapter = await createAdapter({}, { status: "unverified" });
    awsMock.send.mockResolvedValueOnce({
      Contents: [{ Key: "manifest.json", Size: 10 }],
      IsTruncated: false,
    });

    await adapter.listPrefix({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      prefix: "",
    });

    expect(adapter.configStoreMock.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "verified",
        lastValidation: expect.objectContaining({
          ok: true,
          message: "Successfully listed bucket/",
        }),
      }),
    );
  });

  it("does not rewrite already verified connections after a successful prefix list", async () => {
    const adapter = await createAdapter({}, { status: "verified" });
    awsMock.send.mockResolvedValueOnce({
      Contents: [{ Key: "manifest.json", Size: 10 }],
      IsTruncated: false,
    });

    await adapter.listPrefix({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      prefix: "",
    });

    expect(adapter.configStoreMock.patchConnection).not.toHaveBeenCalled();
  });

  it("validates connections and pinned buckets", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: ["manual"] });
    awsMock.send
      .mockResolvedValueOnce({ Buckets: [{ Name: "visible" }] })
      .mockResolvedValueOnce({});

    const result = await adapter.testConnection("conn" as ConnectionId);

    expect(result.ok).toBe(true);
    expect(result.buckets?.map((bucket) => bucket.name)).toEqual(["visible", "manual"]);
  });

  it("normalizes validation connection ids before provider reads and diagnostics", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: [] });
    awsMock.send.mockResolvedValueOnce({ Buckets: [] });

    const result = await adapter.testConnection(" conn " as ConnectionId);

    expect(result).toEqual(
      expect.objectContaining({
        ok: true,
        message: "Connected. 0 bucket(s) visible or pinned.",
      }),
    );
    expect(adapter.configStoreMock.findConnection).toHaveBeenCalledWith("conn");
    expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId: "conn",
        operation: "test-connection",
      }),
    );
  });

  it("records malformed validation ids without touching stores or provider clients", async () => {
    const adapter = await createAdapter();

    const result = await adapter.testConnection(" " as ConnectionId);

    expect(result).toEqual(
      expect.objectContaining({
        ok: false,
        message: "Connection id must not be empty.",
        error: expect.objectContaining({ category: "unknown" }),
      }),
    );
    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
    expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "test-connection",
        message: "Connection id must not be empty.",
      }),
    );
  });

  it("keeps Test Connection pinned buckets verified through minimal-list fallback", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: ["manual"] });
    awsMock.send
      .mockResolvedValueOnce({ Buckets: [] })
      .mockRejectedValueOnce({ name: "AccessDenied", message: "HeadBucket denied" })
      .mockResolvedValueOnce({ Contents: [], IsTruncated: false });

    const result = await adapter.testConnection("conn" as ConnectionId);

    expect(result).toEqual(
      expect.objectContaining({
        ok: true,
        buckets: [
          {
            name: "manual",
            status: "verified",
            manuallyPinned: true,
          },
        ],
      }),
    );
    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "ListBucketsCommand",
      "HeadBucketCommand",
      "ListObjectsV2Command",
    ]);
    expect(adapter.configStoreMock.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        lastValidation: expect.objectContaining({
          ok: true,
          buckets: [
            expect.objectContaining({
              name: "manual",
              status: "verified",
            }),
          ],
        }),
      }),
    );
  });

  it("fails Test Connection when bucket discovery reports a signature error", async () => {
    const adapter = await createAdapter({}, { pinnedBuckets: ["manual"], status: "verified" });
    awsMock.send.mockRejectedValueOnce({
      name: "SignatureDoesNotMatch",
      message: "The request signature did not match.",
      $metadata: { httpStatusCode: 403, requestId: "REQ-SIG" },
    });

    const result = await adapter.testConnection("conn" as ConnectionId);

    expect(result).toEqual(
      expect.objectContaining({
        ok: false,
        error: expect.objectContaining({
          category: "signature",
          providerRequestId: "REQ-SIG",
        }),
      }),
    );
    expect(adapter.configStoreMock.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "error",
        lastValidation: expect.objectContaining({
          ok: false,
          error: expect.objectContaining({ category: "signature" }),
        }),
      }),
    );
    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "ListBucketsCommand",
    ]);
  });

  it("records failed validation when stored credentials are unavailable", async () => {
    const adapter = await createAdapter({}, { status: "verified" }, async () => {
      throw new Error("No stored credentials for this connection.");
    });

    const result = await adapter.testConnection("conn" as ConnectionId);

    expect(result).toEqual(
      expect.objectContaining({
        ok: false,
        message: "No stored credentials are available for this connection.",
        error: expect.objectContaining({
          category: "credentials-unavailable",
          hint: expect.stringContaining("Re-enter"),
        }),
      }),
    );
    expect(adapter.configStoreMock.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "error",
        lastValidation: expect.objectContaining({
          ok: false,
          error: expect.objectContaining({ category: "credentials-unavailable" }),
        }),
      }),
    );
    expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "test-connection",
        message: "No stored credentials are available for this connection.",
        raw: expect.stringContaining("No stored credentials"),
      }),
    );
  });

  it("reports missing validation connections without persisting stale status", async () => {
    const adapter = await createAdapter();
    adapter.configStoreMock.findConnection.mockReturnValue(
      undefined as unknown as ConnectionMetadata,
    );

    const result = await adapter.testConnection("missing" as ConnectionId);

    expect(result).toEqual(
      expect.objectContaining({
        ok: false,
        message: "Connection not found.",
        error: expect.objectContaining({ category: "unknown" }),
      }),
    );
    expect(adapter.configStoreMock.patchConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
    expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId: "missing",
        operation: "test-connection",
        endpoint: undefined,
        region: undefined,
        message: "Connection not found.",
      }),
    );
  });

  it("constructs endpoint, addressing, TLS, CA, and proxy-aware client options", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-ca-"));
    try {
      const caPath = join(root, "ca.pem");
      await writeFile(caPath, "-----BEGIN CERTIFICATE-----\nfixture\n-----END CERTIFICATE-----");
      const adapter = await createAdapter(
        {},
        {
          endpoint: "https://storage.example.test",
          addressing: "virtual",
          customCaBundlePath: caPath,
          skipTlsVerify: true,
          pinnedBuckets: [],
        },
      );
      awsMock.send.mockResolvedValueOnce({ Buckets: [] });

      await adapter.listBuckets("conn" as ConnectionId);

      const clientConfig = awsMock.clientConfigs[0] as Record<string, unknown>;
      expect(clientConfig.endpoint).toBe("https://storage.example.test");
      expect(clientConfig.region).toBe("us-east-1");
      expect(clientConfig.forcePathStyle).toBe(false);
      expect(clientConfig.customUserAgent).toBe(`Bucky/${APP_VERSION} Electron/unknown`);
      expect(clientConfig.credentials).toEqual(
        expect.objectContaining({
          accessKeyId: "AKIA_TEST",
          secretAccessKey: "secret",
        }),
      );
      expect(clientConfig.requestHandler).toBeDefined();

      expect(httpHandlerMock.configs).toHaveLength(1);
      expect(proxyAgentMock.configs).toHaveLength(2);
      for (const config of proxyAgentMock.configs as Array<{
        httpAgent: { options: Record<string, unknown> };
        httpsAgent: { options: { ca?: Buffer; keepAlive?: boolean; rejectUnauthorized?: boolean } };
        getProxyForUrl: (url: string) => string;
      }>) {
        expect(config.httpAgent.options.keepAlive).toBe(true);
        expect(config.httpsAgent.options.keepAlive).toBe(true);
        expect(config.httpsAgent.options.ca?.toString("utf8")).toContain("BEGIN CERTIFICATE");
        expect(config.httpsAgent.options.rejectUnauthorized).toBe(false);
        expect(config.getProxyForUrl).toBeTypeOf("function");
      }
      const proxyResolver = (
        proxyAgentMock.configs[0] as {
          getProxyForUrl: (url: string) => string;
        }
      ).getProxyForUrl;
      const restoreProxyEnv = setProxyEnvironment({
        http_proxy: "http://http-proxy.example.test:8080",
        https_proxy: "http://https-proxy.example.test:8443",
        no_proxy: "",
      });
      try {
        expect(proxyResolver("http://storage.example.test/bucket")).toBe(
          "http://http-proxy.example.test:8080",
        );
        expect(proxyResolver("https://storage.example.test/bucket")).toBe(
          "http://https-proxy.example.test:8443",
        );

        process.env.no_proxy = "storage.example.test";

        expect(proxyResolver("https://storage.example.test/bucket")).toBe("");
      } finally {
        restoreProxyEnv();
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("omits empty endpoints so provider defaults can resolve", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "aws-s3",
        endpoint: "",
        addressing: "virtual",
        pinnedBuckets: [],
      },
    );
    awsMock.send.mockResolvedValueOnce({ Buckets: [] });

    await adapter.listBuckets("conn" as ConnectionId);

    const clientConfig = awsMock.clientConfigs[0] as Record<string, unknown>;
    expect(clientConfig.endpoint).toBeUndefined();
    expect(clientConfig.region).toBe("us-east-1");
    expect(clientConfig.forcePathStyle).toBe(false);
  });

  it("fails validation when a configured custom CA bundle cannot be read", async () => {
    const adapter = await createAdapter(
      {},
      { customCaBundlePath: "/tmp/bucky-missing-ca.pem", status: "verified" },
    );

    const result = await adapter.testConnection("conn" as ConnectionId);

    expect(result).toEqual(
      expect.objectContaining({
        ok: false,
        message: "The configured custom CA bundle could not be read.",
        error: expect.objectContaining({
          category: "tls",
          hint: expect.stringContaining("custom CA bundle path"),
        }),
      }),
    );
    expect(awsMock.send).not.toHaveBeenCalled();
    expect(adapter.configStoreMock.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "error",
        lastValidation: expect.objectContaining({
          ok: false,
          error: expect.objectContaining({ category: "tls" }),
        }),
      }),
    );
    expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "test-connection",
        message: "The configured custom CA bundle could not be read.",
        raw: expect.stringContaining("Custom CA bundle could not be read"),
      }),
    );
  });

  it("bounds direct SDK sends per connection", async () => {
    const adapter = await createAdapter();
    const gate = deferred();
    let active = 0;
    let maxActive = 0;
    let started = 0;
    awsMock.send.mockImplementation(async () => {
      started += 1;
      active += 1;
      maxActive = Math.max(maxActive, active);
      await gate.promise;
      active -= 1;
      return { Contents: [], IsTruncated: false };
    });
    const calls = Array.from({ length: connectionConcurrency() + 1 }, (_item, index) =>
      adapter.listPrefix({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: `prefix-${index}/`,
      }),
    );

    try {
      await waitForCondition(() => started === connectionConcurrency());
      expect(started).toBe(connectionConcurrency());
      expect(maxActive).toBe(connectionConcurrency());
    } finally {
      gate.resolve();
      await Promise.allSettled(calls);
    }

    expect(started).toBe(connectionConcurrency() + 1);
    expect(maxActive).toBe(connectionConcurrency());
  });

  it("keeps direct SDK pools isolated per connection", async () => {
    const adapter = await createAdapter();
    const primaryGate = deferred();
    const secondaryConnectionId = "conn-secondary" as ConnectionId;
    let activePrimary = 0;
    let secondaryStarted = false;
    awsMock.send.mockImplementation(async (command: { input?: { Prefix?: string } }) => {
      if (command.input?.Prefix?.startsWith("primary-")) {
        activePrimary += 1;
        await primaryGate.promise;
        activePrimary -= 1;
        return { Contents: [], IsTruncated: false };
      }
      if (command.input?.Prefix === "secondary/") {
        secondaryStarted = true;
      }
      return { Contents: [], IsTruncated: false };
    });
    const primaryCalls = Array.from({ length: connectionConcurrency() }, (_item, index) =>
      adapter.listPrefix({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        prefix: `primary-${index}/`,
      }),
    );

    try {
      await waitForCondition(() => activePrimary === connectionConcurrency());
      const secondaryCall = adapter.listPrefix({
        connectionId: secondaryConnectionId,
        bucket: "bucket",
        prefix: "secondary/",
      });
      await waitForCondition(() => secondaryStarted);
      await secondaryCall;
    } finally {
      primaryGate.resolve();
      await Promise.allSettled(primaryCalls);
    }

    expect(secondaryStarted).toBe(true);
  });

  it("heads an object and builds inspector details", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        LastModified: new Date("2026-06-05T03:15:00.000Z"),
        ETag: '"d41d8cd98f00b204e9800998ecf8427e"',
        ContentType: "application/json",
        ContentDisposition: 'attachment; filename="manifest.json"',
        ContentEncoding: "gzip",
        CacheControl: "max-age=3600",
        ChecksumSHA256: "LPJNul+wow4m6DsqxbninhsWHlwfp0JecwQzYpOLmCQ=",
        Metadata: { env: "prod" },
      })
      .mockResolvedValueOnce({ Status: "Enabled" });

    const result = await adapter.headObject("conn" as ConnectionId, "bucket", "manifest.json");

    expect(awsMock.send.mock.calls[0]?.[0]?.input.ChecksumMode).toBe("ENABLED");
    expect(result.s3Uri).toBe("s3://bucket/manifest.json");
    expect(result.lastModified).toBe("2026-06-05T03:15:00.000Z");
    expect(result.checksum?.sha256).toBe("LPJNul+wow4m6DsqxbninhsWHlwfp0JecwQzYpOLmCQ=");
    expect(result.contentDisposition).toBe('attachment; filename="manifest.json"');
    expect(result.contentEncoding).toBe("gzip");
    expect(result.cacheControl).toBe("max-age=3600");
    expect(result.versioningWarning).toContain("versioned");
    expect(result.detectedRegion).toBe("us-east-1");
  });

  it("normalizes inspector object identity before provider reads", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        TagSet: [{ Key: "env", Value: "prod" }],
      });

    const result = await adapter.headObject(
      " conn " as ConnectionId,
      " bucket ",
      " manifest.json ",
      true,
    );

    expect(result).toEqual(
      expect.objectContaining({
        bucket: "bucket",
        key: " manifest.json ",
        tags: { env: "prod" },
      }),
    );
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: " manifest.json ",
        ChecksumMode: "ENABLED",
      }),
    );
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: " manifest.json ",
      }),
    );
  });

  it("reports remembered per-bucket regions in inspector details", async () => {
    const adapter = await createAdapter(
      {},
      {
        region: "us-east-1",
        bucketRegions: {
          bucket: "eu-west-1",
        },
      },
    );
    awsMock.send
      .mockResolvedValueOnce({ ContentLength: 12, Metadata: {} })
      .mockResolvedValueOnce({});

    const result = await adapter.headObject("conn" as ConnectionId, "bucket", "manifest.json");

    expect(result.detectedRegion).toBe("eu-west-1");
    expect(awsMock.clientConfigs[0]).toEqual(expect.objectContaining({ region: "eu-west-1" }));
  });

  it("rejects malformed inspector object identity before provider reads", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.headObject(" " as ConnectionId, "bucket", "manifest.json"),
    ).rejects.toThrow("Connection id must not be empty.");
    await expect(
      adapter.headObject("conn" as ConnectionId, {} as unknown as string, "manifest.json"),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(adapter.headObject("conn" as ConnectionId, "bucket", "")).rejects.toThrow(
      "Object key must not be empty.",
    );

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("normalizes all supported inspector checksum headers independently", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        ChecksumCRC32: " crc32-base64 ",
        ChecksumCRC32C: "crc32c-base64",
        ChecksumSHA1: "sha1-base64",
        ChecksumSHA256: "sha256-base64",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        ContentLength: 12,
        ETag: " \t ",
        ChecksumCRC32: "crc32-base64",
        ChecksumCRC32C: " \n ",
        ChecksumSHA1: undefined,
        ChecksumSHA256: 123,
        Metadata: {},
      })
      .mockResolvedValueOnce({});

    const complete = await adapter.headObject("conn" as ConnectionId, "bucket", "checksummed.bin");
    const partial = await adapter.headObject("conn" as ConnectionId, "bucket", "partial.bin");

    expect(complete.checksum).toEqual({
      crc32: "crc32-base64",
      crc32c: "crc32c-base64",
      sha1: "sha1-base64",
      sha256: "sha256-base64",
    });
    expect(partial.etag).toBeUndefined();
    expect(partial.checksum).toEqual({ crc32: "crc32-base64" });
  });

  it("keeps inspector details usable when provider timestamps are malformed", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: "12" as unknown as number,
        LastModified: "not-a-date" as unknown as Date,
        ETag: 123,
        StorageClass: 456,
        ContentType: { malformed: true },
        ContentDisposition: 789,
        ContentEncoding: false,
        CacheControl: ["bad"],
        ChecksumSHA256: 123,
        Metadata: { " owner ": "ops", Owner: "platform", bad: 123, empty: "", " ": "ignored" },
      })
      .mockResolvedValueOnce({});

    const stringTimestamp = await adapter.headObject(
      "conn" as ConnectionId,
      "bucket",
      "manifest.json",
    );

    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        LastModified: new Date(Number.NaN),
        Metadata: {},
      })
      .mockResolvedValueOnce({});

    const invalidDate = await adapter.headObject("conn" as ConnectionId, "bucket", "manifest.json");

    expect(stringTimestamp.lastModified).toBeUndefined();
    expect(stringTimestamp.size).toBeUndefined();
    expect(stringTimestamp.etag).toBeUndefined();
    expect(stringTimestamp.storageClass).toBeUndefined();
    expect(stringTimestamp.contentType).toBeUndefined();
    expect(stringTimestamp.contentDisposition).toBeUndefined();
    expect(stringTimestamp.contentEncoding).toBeUndefined();
    expect(stringTimestamp.cacheControl).toBeUndefined();
    expect(stringTimestamp.checksum).toBeUndefined();
    expect(stringTimestamp.metadata).toEqual({ empty: "", owner: "ops" });
    expect(invalidDate.lastModified).toBeUndefined();
  });

  it("drops blank provider inspector system metadata", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        LastModified: new Date("2026-06-05T03:15:00.000Z"),
        StorageClass: " \t ",
        ContentType: " \n ",
        ContentDisposition: "\t",
        ContentEncoding: "",
        CacheControl: "   ",
        Metadata: {},
      })
      .mockResolvedValueOnce({});

    const details = await adapter.headObject("conn" as ConnectionId, "bucket", "manifest.json");

    expect(details.storageClass).toBeUndefined();
    expect(details.contentType).toBeUndefined();
    expect(details.contentDisposition).toBeUndefined();
    expect(details.contentEncoding).toBeUndefined();
    expect(details.cacheControl).toBeUndefined();
    expect(details.size).toBe(12);
    expect(details.lastModified).toBe("2026-06-05T03:15:00.000Z");
  });

  it("shows inspector versioning warnings for suspended bucket versioning", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        Metadata: {},
      })
      .mockResolvedValueOnce({ Status: "Suspended" });

    const result = await adapter.headObject("conn" as ConnectionId, "bucket", "manifest.json");

    expect(result.versioningWarning).toContain("delete markers");
  });

  it("keeps inspector details usable when bucket versioning cannot be read", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        Metadata: {},
      })
      .mockRejectedValueOnce({
        name: "AccessDenied",
        message: "Versioning read denied",
      });

    const result = await adapter.headObject("conn" as ConnectionId, "bucket", "manifest.json");

    expect(result).toEqual(
      expect.objectContaining({
        bucket: "bucket",
        key: "manifest.json",
        versioningWarning: undefined,
      }),
    );
    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetBucketVersioningCommand",
    ]);
  });

  it("keeps inspector details usable when bucket versioning status is malformed", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        Metadata: {},
      })
      .mockResolvedValueOnce({ Status: 123 });

    const result = await adapter.headObject("conn" as ConnectionId, "bucket", "manifest.json");

    expect(result.versioningWarning).toBeUndefined();
  });

  it("normalizes bucket versioning identity before provider reads", async () => {
    const adapter = await createAdapter();
    const controller = new AbortController();
    awsMock.send.mockResolvedValueOnce({ Status: "Enabled" });

    const status = await adapter.bucketVersioning(" conn " as ConnectionId, " bucket ", {
      abortSignal: controller.signal,
    });

    expect(status).toBe("Enabled");
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("GetBucketVersioningCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({ Bucket: "bucket" });
    expect(awsMock.send.mock.calls[0]?.[1]).toEqual({ abortSignal: controller.signal });
  });

  it("normalizes malformed bucket versioning status to unknown", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({ Status: { malformed: true } });

    const status = await adapter.bucketVersioning("conn" as ConnectionId, "bucket");

    expect(status).toBeUndefined();
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("GetBucketVersioningCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({ Bucket: "bucket" });
  });

  it("rejects malformed bucket versioning identity before provider reads", async () => {
    const adapter = await createAdapter();

    await expect(adapter.bucketVersioning(" " as ConnectionId, "bucket")).rejects.toThrow(
      "Connection id must not be empty.",
    );
    await expect(
      adapter.bucketVersioning("conn" as ConnectionId, [] as unknown as string),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(adapter.bucketVersioning("conn" as ConnectionId, " ")).rejects.toThrow(
      "Bucket must not be empty.",
    );

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("loads object tags into inspector details when requested", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        TagSet: [
          { Key: "env", Value: "prod" },
          { Key: "empty", Value: "" },
          { Key: "flag" },
          { Value: "ignored" },
          { Key: " \t ", Value: "ignored" },
          { Key: "team", Value: "platform" },
          { Key: 123 as unknown as string, Value: "ignored" },
          { Key: "bad-value", Value: 123 as unknown as string },
        ],
      });

    const result = await adapter.headObject(
      "conn" as ConnectionId,
      "bucket",
      "manifest.json",
      true,
    );

    expect(result.tags).toEqual({ empty: "", env: "prod", flag: "", team: "platform" });
    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetBucketVersioningCommand",
      "GetObjectTaggingCommand",
    ]);
  });

  it("keeps inspector details usable when tag loading fails", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 12,
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce({ name: "AccessDenied", message: "Tag read denied" });

    const result = await adapter.headObject(
      "conn" as ConnectionId,
      "bucket",
      "manifest.json",
      true,
    );

    expect(result).toEqual(
      expect.objectContaining({
        bucket: "bucket",
        key: "manifest.json",
        tags: undefined,
      }),
    );
  });

  it("normalizes missing-object head failures for inspector callers", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockRejectedValueOnce({
        name: "NoSuchKey",
        message: "The specified key does not exist.",
        $metadata: { httpStatusCode: 404, requestId: "REQ-HEAD-MISSING" },
      })
      .mockResolvedValueOnce({});

    await expect(
      adapter.headObject("conn" as ConnectionId, "bucket", "missing.txt"),
    ).rejects.toEqual(
      expect.objectContaining({
        category: "not-found",
        providerRequestId: "REQ-HEAD-MISSING",
        hint: expect.stringContaining("object-vs-prefix ambiguity"),
      }),
    );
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

  it("normalizes direct-jump connection and bucket identity while preserving literal keys", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({ ContentLength: 12, Metadata: {} })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        CommonPrefixes: [],
        Contents: [{ Key: " report.txt ", Size: 12 }],
        IsTruncated: false,
      });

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
        selectedKey: " report.txt ",
        treatedAs: "object",
      }),
    );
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

  it("preserves literal spaces in s3 URI direct-jump keys", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({ ContentLength: 12, Metadata: {} })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        CommonPrefixes: [],
        Contents: [{ Key: "folder/ report.txt ", Size: 12 }],
        IsTruncated: false,
      });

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

  it("decodes percent-encoded s3 URI direct-jump bucket segments without decoding keys", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({ ContentLength: 12, Metadata: {} })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        CommonPrefixes: [],
        Contents: [{ Key: "folder/report%2Dfinal.txt", Size: 12 }],
        IsTruncated: false,
      });

    const result = await adapter.directJump(
      "conn" as ConnectionId,
      "bucket",
      "s3://reports%2Darchive/folder/report%2Dfinal.txt",
    );

    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "reports-archive",
        Key: "folder/report%2Dfinal.txt",
      }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        bucket: "reports-archive",
        prefix: "folder/",
        selectedKey: "folder/report%2Dfinal.txt",
        treatedAs: "object",
      }),
    );
  });

  it("recognizes direct-jump S3 URI schemes case-insensitively", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({ ContentLength: 12, Metadata: {} })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        CommonPrefixes: [],
        Contents: [{ Key: "folder/report.txt", Size: 12 }],
        IsTruncated: false,
      });

    const result = await adapter.directJump(
      "conn" as ConnectionId,
      "bucket",
      "S3://archive/folder/report.txt",
    );

    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ Bucket: "archive", Key: "folder/report.txt" }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        bucket: "archive",
        prefix: "folder/",
        selectedKey: "folder/report.txt",
        treatedAs: "object",
      }),
    );
  });

  it("keeps malformed percent-escaped s3 URI bucket segments literal", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      CommonPrefixes: [],
      Contents: [],
      IsTruncated: false,
    });

    const result = await adapter.directJump("conn" as ConnectionId, "bucket", "s3://bad%ZZ/");

    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ Bucket: "bad%ZZ", Prefix: "" }),
    );
    expect(result).toEqual(
      expect.objectContaining({
        bucket: "bad%ZZ",
        prefix: "",
        treatedAs: "prefix",
      }),
    );
  });

  it("rejects malformed s3 URI direct jumps with empty bucket segments before provider calls", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.directJump("conn" as ConnectionId, "bucket", "s3:///folder"),
    ).rejects.toThrow("S3 URI bucket must not be empty.");

    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("rejects s3 URI direct-jump bucket segments that decode to path separators", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.directJump("conn" as ConnectionId, "bucket", "s3://reports%2Farchive/folder"),
    ).rejects.toThrow("S3 URI bucket must not contain path separators.");

    expect(awsMock.send).not.toHaveBeenCalled();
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

  it("presigns with expiry clamping", async () => {
    const adapter = await createAdapter({
      sessionExpiresAt: new Date(Date.now() + 60_000).toISOString(),
      sessionToken: "token",
    });
    awsMock.signedUrl.mockResolvedValue("https://signed.example.test");

    const result = await adapter.presign({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "manifest.json",
      expiresInSeconds: 10_000,
      filename: 'résumé"\nreport.json',
    });

    expect(result.url).toBe("https://signed.example.test");
    expect(result.expiresInSeconds).toBeLessThanOrEqual(60);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(awsMock.signedUrl.mock.calls[0]?.[1]?.input).toEqual(
      expect.objectContaining({
        ResponseContentDisposition:
          'attachment; filename="r_sum_\\"_report.json"; filename*=UTF-8\'\'r%C3%A9sum%C3%A9%22_report.json',
      }),
    );
  });

  it("warns for temporary presign credentials without a parseable expiration", async () => {
    const adapter = await createAdapter({
      sessionToken: "token",
      sessionExpiresAt: "not-a-date",
    });
    awsMock.signedUrl.mockResolvedValue("https://signed.example.test");

    const result = await adapter.presign({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "manifest.json",
      expiresInSeconds: 600,
    });

    expect(result.expiresInSeconds).toBe(600);
    expect(result.warnings).toContain(
      "This connection uses temporary credentials; the URL expires when the session token expires.",
    );
    expect(result.warnings).toContain(
      "Session expiration could not be parsed; expiry was not session-clamped.",
    );
  });

  it("normalizes malformed presign inputs before signing", async () => {
    const adapter = await createAdapter();
    awsMock.signedUrl.mockResolvedValue("https://signed.example.test");

    const result = await adapter.presign({
      connectionId: " conn " as ConnectionId,
      bucket: " bucket ",
      key: " manifest.json ",
      expiresInSeconds: Number.NaN,
      filename: { unsafe: true } as unknown as string,
    });

    expect(result.expiresInSeconds).toBe(DEFAULT_PRESIGN_SECONDS);
    expect(awsMock.signedUrl.mock.calls[0]?.[1]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: " manifest.json ",
        ResponseContentDisposition: undefined,
      }),
    );
    expect(awsMock.signedUrl.mock.calls[0]?.[2]).toEqual({
      expiresIn: DEFAULT_PRESIGN_SECONDS,
    });
  });

  it("defaults non-number presign expiries before signing", async () => {
    const adapter = await createAdapter();
    awsMock.signedUrl.mockResolvedValue("https://signed.example.test");

    const result = await adapter.presign({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "manifest.json",
      expiresInSeconds: "900" as unknown as number,
    });

    expect(result.expiresInSeconds).toBe(DEFAULT_PRESIGN_SECONDS);
    expect(awsMock.signedUrl.mock.calls[0]?.[2]).toEqual({
      expiresIn: DEFAULT_PRESIGN_SECONDS,
    });
  });

  it("rejects malformed presign identity before signing", async () => {
    const adapter = await createAdapter();

    await expect(adapter.presign(null as unknown as PresignRequest)).rejects.toThrow(
      "Presign request must be an object.",
    );
    await expect(
      adapter.presign({
        connectionId: " ",
        bucket: "bucket",
        key: "manifest.json",
        expiresInSeconds: 900,
      } as PresignRequest),
    ).rejects.toThrow("Connection id must not be empty.");
    await expect(
      adapter.presign({
        connectionId: "conn" as ConnectionId,
        bucket: {},
        key: "manifest.json",
        expiresInSeconds: 900,
      } as unknown as PresignRequest),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      adapter.presign({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "",
        expiresInSeconds: 900,
      }),
    ).rejects.toThrow("Object key must not be empty.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.signedUrl).not.toHaveBeenCalled();
  });

  it("previews text content and refuses oversized objects", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 5,
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
        ContentType: "text/plain",
      });

    const text = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "hello.txt",
    });

    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 10_000_000,
        ContentType: "application/octet-stream",
        Metadata: {},
      })
      .mockResolvedValueOnce({});

    const tooLarge = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "large.bin",
    });

    expect(text).toEqual(expect.objectContaining({ kind: "text", text: "hello" }));
    expect(tooLarge).toEqual(
      expect.objectContaining({
        kind: "too-large",
        bytesFetched: 0,
        contentType: "application/octet-stream",
      }),
    );
    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetBucketVersioningCommand",
      "GetObjectCommand",
      "HeadObjectCommand",
      "GetBucketVersioningCommand",
    ]);
  });

  it("previews web-readable provider bodies without requiring Node streams", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 5,
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode("hello"));
            controller.close();
          },
        }),
        ContentType: "text/plain",
      });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "hello.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "hello",
        bytesFetched: 5,
      }),
    );
  });

  it("previews inline provider string and byte bodies with the same byte cap", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: "inline text",
        ContentType: "text/plain",
      })
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: new Uint8Array(DEFAULT_PREVIEW_BYTE_LIMIT + 1),
        ContentType: "text/plain",
      });

    const text = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "inline.txt",
    });
    const tooLarge = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "inline-large.txt",
    });

    expect(text).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "inline text",
        bytesFetched: 11,
      }),
    );
    expect(tooLarge).toEqual(
      expect.objectContaining({
        kind: "too-large",
        bytesFetched: DEFAULT_PREVIEW_BYTE_LIMIT,
        contentType: "text/plain",
      }),
    );
  });

  it("previews ArrayBuffer views and sync iterable provider bodies", async () => {
    const adapter = await createAdapter();
    const viewBytes = new TextEncoder().encode("view text");
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: new DataView(viewBytes.buffer),
        ContentType: "text/plain",
      })
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: [Buffer.from("sync "), "chunks"],
        ContentType: "text/plain",
      });

    const view = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "view.txt",
    });
    const iterable = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "iterable.txt",
    });

    expect(view).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "view text",
        bytesFetched: 9,
      }),
    );
    expect(iterable).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "sync chunks",
        bytesFetched: 11,
      }),
    );
  });

  it("previews Buffer, ArrayBuffer, and async iterable provider bodies", async () => {
    const adapter = await createAdapter();
    const arrayBufferBytes = new TextEncoder().encode("array buffer text");
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: Buffer.from("buffer text"),
        ContentType: "text/plain",
      })
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: arrayBufferBytes.buffer,
        ContentType: "text/plain",
      })
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: (async function* () {
          yield Buffer.from("async ");
          yield new Uint8Array([105, 116, 101, 114, 97, 98, 108, 101]);
        })(),
        ContentType: "text/plain",
      });

    const buffer = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "buffer.txt",
    });
    const arrayBuffer = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "array-buffer.txt",
    });
    const asyncIterable = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "async-iterable.txt",
    });

    expect(buffer).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "buffer text",
        bytesFetched: 11,
      }),
    );
    expect(arrayBuffer).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "array buffer text",
        bytesFetched: 17,
      }),
    );
    expect(asyncIterable).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "async iterable",
        bytesFetched: 14,
      }),
    );
  });

  it("previews callable async and sync iterable provider bodies", async () => {
    const adapter = await createAdapter();
    const callableAsyncIterable = Object.assign(() => undefined, {
      async *[Symbol.asyncIterator]() {
        yield Buffer.from("callable ");
        yield "async";
      },
    });
    const callableIterable = Object.assign(() => undefined, {
      *[Symbol.iterator]() {
        yield Buffer.from("callable ");
        yield "sync";
      },
    });
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: callableAsyncIterable,
        ContentType: "text/plain",
      })
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: callableIterable,
        ContentType: "text/plain",
      });

    const asyncPreview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "callable-async.txt",
    });
    const syncPreview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "callable-sync.txt",
    });

    expect(asyncPreview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "callable async",
        bytesFetched: 14,
      }),
    );
    expect(syncPreview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "callable sync",
        bytesFetched: 13,
      }),
    );
  });

  it("previews sized Blob provider bodies without reading oversized blobs", async () => {
    const adapter = await createAdapter();
    const oversizeBlob = {
      size: DEFAULT_PREVIEW_BYTE_LIMIT + 1,
      arrayBuffer: vi.fn(async () => new ArrayBuffer(0)),
    };
    const misreportedBlob = {
      size: 1,
      arrayBuffer: vi.fn(async () => new Uint8Array(DEFAULT_PREVIEW_BYTE_LIMIT + 1).buffer),
    };
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: new Blob(["blob text"]),
        ContentType: "text/plain",
      })
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: oversizeBlob,
        ContentType: "text/plain",
      })
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: misreportedBlob,
        ContentType: "text/plain",
      });

    const text = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "blob.txt",
    });
    const tooLarge = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "large-blob.txt",
    });
    const misreportedTooLarge = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "misreported-blob.txt",
    });

    expect(text).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "blob text",
        bytesFetched: 9,
      }),
    );
    expect(tooLarge).toEqual(
      expect.objectContaining({
        kind: "too-large",
        bytesFetched: DEFAULT_PREVIEW_BYTE_LIMIT,
      }),
    );
    expect(oversizeBlob.arrayBuffer).not.toHaveBeenCalled();
    expect(misreportedTooLarge).toEqual(
      expect.objectContaining({
        kind: "too-large",
        bytesFetched: DEFAULT_PREVIEW_BYTE_LIMIT,
      }),
    );
    expect(misreportedBlob.arrayBuffer).toHaveBeenCalledOnce();
  });

  it("falls back when provider preview bodies are not readable", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: { unexpected: true },
        ContentType: "text/plain",
      });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "malformed-body.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "error",
        bytesFetched: 0,
        message:
          "Preview could not read object bytes safely. Download the object to inspect the full content.",
      }),
    );
  });

  it("normalizes preview object identity before provider reads", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 5,
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
        ContentType: "text/plain",
      });

    const preview = await adapter.preview({
      connectionId: " conn " as ConnectionId,
      bucket: " bucket ",
      key: " hello.txt ",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        title: " hello.txt ",
        text: "hello",
      }),
    );
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: " hello.txt ",
        ChecksumMode: "ENABLED",
      }),
    );
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: " hello.txt ",
      }),
    );
  });

  it("rejects malformed preview object identity before provider reads", async () => {
    const adapter = await createAdapter();

    await expect(adapter.preview(null as unknown as PreviewRequest)).rejects.toThrow(
      "Preview request must be an object.",
    );
    await expect(
      adapter.preview({
        connectionId: " ",
        bucket: "bucket",
        key: "hello.txt",
      } as PreviewRequest),
    ).rejects.toThrow("Connection id must not be empty.");
    await expect(
      adapter.preview({
        connectionId: "conn" as ConnectionId,
        bucket: ["bucket"],
        key: "hello.txt",
      } as unknown as PreviewRequest),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      adapter.preview({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "",
      }),
    ).rejects.toThrow("Object key must not be empty.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("falls back to key extension when provider preview content types are malformed", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: "5" as unknown as number,
        ContentType: { malformed: true },
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: Readable.from(["hello"]),
        ContentType: ["bad"],
      });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "hello.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        contentType: "text/plain",
        text: "hello",
      }),
    );
  });

  it("falls back from blank provider preview content types to key inference", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 24,
        ContentType: " \t ",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: Readable.from([pngHeader(48, 32)]),
        ContentType: " \n ",
      });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "diagram.png",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "image",
        contentType: "image/png",
        dataUrl: expect.stringMatching(/^data:image\/png;base64,/u),
      }),
    );
  });

  it("passes abort signals to preview metadata and body requests", async () => {
    const adapter = await createAdapter();
    const controller = new AbortController();
    mockPreviewObject("text/plain", Buffer.from("hello"));

    await adapter.preview(
      {
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "hello.txt",
      },
      { abortSignal: controller.signal },
    );

    expect(awsMock.send.mock.calls[0]?.[1]).toEqual({ abortSignal: controller.signal });
    expect(awsMock.send.mock.calls[1]?.[1]).toEqual({ abortSignal: controller.signal });
    expect(awsMock.send.mock.calls[2]?.[1]).toEqual({ abortSignal: controller.signal });
  });

  it("falls back for supported-size non-text previews without decoding bytes as text", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("application/octet-stream", Buffer.from([0xff, 0xd8, 0x00, 0x01]));

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "binary.bin",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "unsupported",
        contentType: "application/octet-stream",
        bytesFetched: 4,
        message: "Unsupported preview type. Download the object to inspect it.",
      }),
    );
    expect(previewCodecMock.decode).not.toHaveBeenCalled();
  });

  it("falls back when preview content type cannot be inferred", async () => {
    const adapter = await createAdapter();
    mockPreviewObject(undefined, Buffer.from("raw bytes"));

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "binary-object",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "unsupported",
        contentType: undefined,
        bytesFetched: 9,
        message: "Unsupported preview type. Download the object to inspect it.",
      }),
    );
    expect(previewCodecMock.decode).not.toHaveBeenCalled();
  });

  it("infers textual preview content types when the provider omits them", async () => {
    const adapter = await createAdapter();
    mockPreviewObject(undefined, Buffer.from("plain text\n"));

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "notes.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        contentType: "text/plain",
        bytesFetched: 11,
        text: "plain text\n",
      }),
    );
  });

  it("treats missing preview bodies as bounded empty content", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 0,
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        ContentType: "text/plain",
      });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "empty.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        bytesFetched: 0,
        text: "",
      }),
    );
    expect(previewCodecMock.decode).toHaveBeenCalledWith(Buffer.alloc(0), "utf8");
  });

  it("escapes unsafe preview text controls", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("text/plain", Buffer.from("safe\r\u001b[31m\u0000\nnext"));

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "controls.log",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "log",
        text: "safe\\u000d\\u001b[31m\\u0000\nnext",
      }),
    );
  });

  it("uses declared preview charsets before byte detection", async () => {
    const adapter = await createAdapter();
    const bytes = Buffer.from([0x63, 0x61, 0x66, 0xe9]);
    mockPreviewObject("text/plain; charset=ISO-8859-1", bytes);
    previewCodecMock.detect.mockImplementation(() => "utf8");
    previewCodecMock.decode.mockImplementation((input: Buffer, encoding: string) => {
      expect(input).toEqual(bytes);
      return encoding === "iso-8859-1" ? "café" : "wrong encoding";
    });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "latin1.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "café",
      }),
    );
    expect(previewCodecMock.decode).toHaveBeenCalledWith(bytes, "iso-8859-1");
    expect(previewCodecMock.detect).not.toHaveBeenCalled();
  });

  it("falls back to byte-detected preview encodings when declared charsets fail", async () => {
    const adapter = await createAdapter();
    const bytes = Buffer.from([0x63, 0x61, 0x66, 0xe9]);
    mockPreviewObject("text/plain; charset=x-unsupported", bytes);
    previewCodecMock.detect.mockImplementation(() => "windows-1252");
    previewCodecMock.decode.mockImplementation((input: Buffer, encoding: string) => {
      expect(input).toEqual(bytes);
      if (encoding === "x-unsupported") {
        throw new Error("unsupported charset");
      }
      return encoding === "windows-1252" ? "café" : "wrong encoding";
    });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "detected.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "café",
      }),
    );
    expect(previewCodecMock.decode).toHaveBeenCalledWith(bytes, "x-unsupported");
    expect(previewCodecMock.decode).toHaveBeenCalledWith(bytes, "windows-1252");
  });

  it("falls back to UTF-8 when byte-detected preview decoding fails", async () => {
    const adapter = await createAdapter();
    const bytes = Buffer.from("detected decode fallback");
    mockPreviewObject("text/plain", bytes);
    previewCodecMock.detect.mockImplementation(() => "windows-1252");
    previewCodecMock.decode.mockImplementation((input: Buffer, encoding: string) => {
      expect(input).toEqual(bytes);
      if (encoding === "windows-1252") {
        throw new Error("detected decode failed");
      }
      return "detected decode fallback";
    });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "detected-decode-failure.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "detected decode fallback",
      }),
    );
    expect(previewCodecMock.decode).toHaveBeenNthCalledWith(1, bytes, "windows-1252");
    expect(previewCodecMock.decode).toHaveBeenNthCalledWith(2, bytes, "utf8");
  });

  it("ignores malformed byte-detected preview encodings", async () => {
    const adapter = await createAdapter();
    const bytes = Buffer.from("plain text");
    mockPreviewObject("text/plain", bytes);
    previewCodecMock.detect.mockImplementation(() => "utf-8\u0000");

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "malformed-detected-encoding.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "plain text",
      }),
    );
    expect(previewCodecMock.decode).toHaveBeenCalledOnce();
    expect(previewCodecMock.decode).toHaveBeenCalledWith(bytes, "utf8");
  });

  it("falls back to UTF-8 when preview encoding detection fails", async () => {
    const adapter = await createAdapter();
    const bytes = Buffer.from("fallback text");
    mockPreviewObject("text/plain", bytes);
    previewCodecMock.detect.mockImplementation(() => {
      throw new Error("detector failed");
    });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "detector-error.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "fallback text",
      }),
    );
    expect(previewCodecMock.decode).toHaveBeenCalledOnce();
    expect(previewCodecMock.decode).toHaveBeenCalledWith(bytes, "utf8");
  });

  it("ignores non-string byte-detected preview encodings", async () => {
    const adapter = await createAdapter();
    const bytes = Buffer.from("numeric detector result");
    mockPreviewObject("text/plain", bytes);
    previewCodecMock.detect.mockImplementation(() => 1252);

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "numeric-detected-encoding.txt",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "numeric detector result",
      }),
    );
    expect(previewCodecMock.decode).toHaveBeenCalledOnce();
    expect(previewCodecMock.decode).toHaveBeenCalledWith(bytes, "utf8");
  });

  it("ignores overlong preview encoding labels", async () => {
    const adapter = await createAdapter();
    const declaredBytes = Buffer.from("declared fallback");
    const detectedBytes = Buffer.from("detected fallback");
    const longEncoding = "x-".padEnd(65, "a");
    mockPreviewObject(`text/plain; charset=${longEncoding}`, declaredBytes);
    mockPreviewObject("text/plain", detectedBytes);
    previewCodecMock.detect
      .mockImplementationOnce(() => undefined)
      .mockImplementationOnce(() => longEncoding);

    const declaredPreview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "overlong-declared-encoding.txt",
    });
    const detectedPreview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "overlong-detected-encoding.txt",
    });

    expect(declaredPreview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "declared fallback",
      }),
    );
    expect(detectedPreview).toEqual(
      expect.objectContaining({
        kind: "text",
        text: "detected fallback",
      }),
    );
    expect(previewCodecMock.decode).toHaveBeenCalledTimes(2);
    expect(previewCodecMock.decode).toHaveBeenNthCalledWith(1, declaredBytes, "utf8");
    expect(previewCodecMock.decode).toHaveBeenNthCalledWith(2, detectedBytes, "utf8");
  });

  it("classifies JSON, CSV, and log previews by content type or key extension", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("text/plain", Buffer.from('{"ok":true}'));
    mockPreviewObject("application/octet-stream", Buffer.from("a,b\n1,2\n"));
    mockPreviewObject("application/problem+json", Buffer.from('{"title":"blocked"}'));
    mockPreviewObject("text/csv; charset=utf-8", Buffer.from("name,value\nok,true\n"));
    mockPreviewObject("text/plain", Buffer.from("2026-06-06 ok"));
    mockPreviewObject("APPLICATION/X-LOG", Buffer.from("upper type"));

    const json = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "report.json",
    });
    const csv = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "report.csv",
    });
    const jsonByContentType = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "problem",
    });
    const csvByContentType = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "spreadsheet",
    });
    const logByExtension = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "events.log",
    });
    const logByContentType = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "events.txt",
    });

    expect(json.kind).toBe("json");
    expect(csv.kind).toBe("csv");
    expect(jsonByContentType.kind).toBe("json");
    expect(csvByContentType.kind).toBe("csv");
    expect(logByExtension.kind).toBe("log");
    expect(logByContentType.kind).toBe("log");
  });

  it("previews common textual config and docs files from provider-specific or generic content types", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("application/x-yaml", Buffer.from("enabled: true\n"));
    mockPreviewObject("application/toml", Buffer.from("enabled = true\n"));
    mockPreviewObject("application/octet-stream", Buffer.from("# Release notes\n"));
    mockPreviewObject("application/octet-stream", Buffer.from("export const metadata = {};\n"));
    mockPreviewObject("application/octet-stream", Buffer.from("[default]\nregion = us-east-1\n"));
    mockPreviewObject("application/octet-stream", Buffer.from("APP_ENV=dev\n"));
    mockPreviewObject(undefined, Buffer.from("dist/\n"));
    mockPreviewObject("application/octet-stream", Buffer.from("port=9000\n"));
    mockPreviewObject("application/octet-stream", Buffer.from("feature.enabled=true\n"));
    mockPreviewObject("application/octet-stream", Buffer.from("printf ok\n"));
    mockPreviewObject("application/octet-stream", Buffer.from("select 1;\n"));
    mockPreviewObject(undefined, Buffer.from("all:\n\ttrue\n"));
    mockPreviewObject(undefined, Buffer.from("FROM scratch\n"));
    mockPreviewObject(undefined, Buffer.from("Copyright notice\n"));

    const yaml = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "settings",
    });
    const toml = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "settings",
    });
    const markdown = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "README.md",
    });
    const mdx = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "content/post.mdx",
    });
    const ini = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "profile.ini",
    });
    const envFile = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "configs/.env",
    });
    const ignoreFile = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: ".gitignore",
    });
    const cfg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "settings.cfg",
    });
    const properties = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "application.properties",
    });
    const shellScript = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "scripts/bootstrap.sh",
    });
    const sql = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "queries/list.sql",
    });
    const makefile = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "Makefile",
    });
    const dockerfile = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "containers/Dockerfile",
    });
    const license = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "LICENSE",
    });

    expect(yaml).toEqual(expect.objectContaining({ kind: "text", text: "enabled: true\n" }));
    expect(toml).toEqual(expect.objectContaining({ kind: "text", text: "enabled = true\n" }));
    expect(markdown).toEqual(expect.objectContaining({ kind: "text", text: "# Release notes\n" }));
    expect(mdx).toEqual(
      expect.objectContaining({ kind: "text", text: "export const metadata = {};\n" }),
    );
    expect(ini).toEqual(
      expect.objectContaining({ kind: "text", text: "[default]\nregion = us-east-1\n" }),
    );
    expect(envFile).toEqual(expect.objectContaining({ kind: "text", text: "APP_ENV=dev\n" }));
    expect(ignoreFile).toEqual(expect.objectContaining({ kind: "text", text: "dist/\n" }));
    expect(cfg).toEqual(expect.objectContaining({ kind: "text", text: "port=9000\n" }));
    expect(properties).toEqual(
      expect.objectContaining({ kind: "text", text: "feature.enabled=true\n" }),
    );
    expect(shellScript).toEqual(expect.objectContaining({ kind: "text", text: "printf ok\n" }));
    expect(sql).toEqual(expect.objectContaining({ kind: "text", text: "select 1;\n" }));
    expect(makefile).toEqual(expect.objectContaining({ kind: "text", text: "all:\n\ttrue\n" }));
    expect(dockerfile).toEqual(expect.objectContaining({ kind: "text", text: "FROM scratch\n" }));
    expect(license).toEqual(expect.objectContaining({ kind: "text", text: "Copyright notice\n" }));
  });

  it("previews XML and script-like provider content types as text", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("application/xml", Buffer.from("<root />\n"));
    mockPreviewObject("application/typescript", Buffer.from("export const ok = true;\n"));
    mockPreviewObject("application/javascript", Buffer.from("console.log('ok');\n"));
    mockPreviewObject("application/x-sh", Buffer.from("printf ok\n"));
    mockPreviewObject("application/sql", Buffer.from("select 1;\n"));

    const xml = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "document",
    });
    const typescript = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "script",
    });
    const javascript = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "browser-code",
    });
    const shellScript = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "script",
    });
    const sql = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "query",
    });

    expect(xml).toEqual(expect.objectContaining({ kind: "text", text: "<root />\n" }));
    expect(typescript).toEqual(
      expect.objectContaining({ kind: "text", text: "export const ok = true;\n" }),
    );
    expect(javascript).toEqual(
      expect.objectContaining({ kind: "text", text: "console.log('ok');\n" }),
    );
    expect(shellScript).toEqual(expect.objectContaining({ kind: "text", text: "printf ok\n" }));
    expect(sql).toEqual(expect.objectContaining({ kind: "text", text: "select 1;\n" }));
  });

  it("falls back when preview streams exceed caps or text cannot decode safely", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 1,
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: Readable.from([Buffer.alloc(DEFAULT_PREVIEW_BYTE_LIMIT + 1)]),
        ContentType: "text/plain",
      });

    const tooLarge = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "streaming.log",
    });

    previewCodecMock.decode.mockImplementationOnce(() => {
      throw new Error("decode failed");
    });
    mockPreviewObject("text/plain", Buffer.from([0xff]));

    const unsupported = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "bad.txt",
    });

    expect(tooLarge).toEqual(
      expect.objectContaining({
        kind: "too-large",
        bytesFetched: DEFAULT_PREVIEW_BYTE_LIMIT,
      }),
    );
    expect(unsupported).toEqual(
      expect.objectContaining({
        kind: "unsupported",
        message: expect.stringContaining("could not be decoded safely"),
      }),
    );
  });

  it("falls back when preview body reads time out", async () => {
    vi.useFakeTimers();
    try {
      const adapter = await createAdapter();
      awsMock.send
        .mockResolvedValueOnce({
          ContentLength: 5,
          ContentType: "text/plain",
          Metadata: {},
        })
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({
          Body: hangingPreviewReadable(),
          ContentType: "text/plain",
        });

      const pending = adapter.preview({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "slow.log",
      });
      await vi.advanceTimersByTimeAsync(DEFAULT_PREVIEW_TIMEOUT_MS + 1);

      await expect(pending).resolves.toEqual(
        expect.objectContaining({
          kind: "error",
          message: expect.stringContaining("timed out"),
        }),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back when Blob-like preview bodies time out", async () => {
    vi.useFakeTimers();
    try {
      const adapter = await createAdapter();
      const body = {
        size: 5,
        arrayBuffer: vi.fn(() => new Promise<ArrayBuffer>(() => undefined)),
      };
      awsMock.send
        .mockResolvedValueOnce({
          ContentLength: 5,
          ContentType: "text/plain",
          Metadata: {},
        })
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({
          Body: body,
          ContentType: "text/plain",
        });

      const pending = adapter.preview({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "slow-blob.log",
      });
      await vi.advanceTimersByTimeAsync(DEFAULT_PREVIEW_TIMEOUT_MS + 1);

      await expect(pending).resolves.toEqual(
        expect.objectContaining({
          kind: "error",
          message: expect.stringContaining("timed out"),
        }),
      );
      expect(body.arrayBuffer).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns a bounded preview error when object body reads fail", async () => {
    const adapter = await createAdapter();
    const body = new Readable({
      read() {
        this.destroy(new Error("read failed"));
      },
    });
    awsMock.send
      .mockResolvedValueOnce({
        ContentLength: 5,
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: body,
        ContentType: "text/plain",
      });

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "broken.log",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "error",
        title: "broken.log",
        bytesFetched: 0,
        message:
          "Preview could not read object bytes safely. Download the object to inspect the full content.",
      }),
    );
  });

  it("previews only images within the pixel budget", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("image/png", pngHeader(32, 32));
    mockPreviewObject("image/png", pngHeader(100_000, 100_000));

    const small = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "small.png",
    });
    const huge = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "huge.png",
    });

    expect(small).toEqual(expect.objectContaining({ kind: "image" }));
    expect(huge).toEqual(
      expect.objectContaining({
        kind: "too-large",
        message: expect.stringContaining("preview pixel cap"),
      }),
    );
  });

  it("recognizes common image dimensions before rendering previews", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("image/gif", gifHeader(48, 32));
    mockPreviewObject("image/jpeg", jpegHeader(48, 32));
    mockPreviewObject("image/webp", webpHeader(48, 32));
    mockPreviewObject("image/svg+xml", Buffer.from("<svg></svg>"));

    const gif = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "image.gif",
    });
    const jpeg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "image.jpg",
    });
    const webp = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "image.webp",
    });
    const svg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "image.svg",
    });

    expect(gif.kind).toBe("image");
    expect(jpeg.kind).toBe("image");
    expect(webp.kind).toBe("image");
    expect(svg).toEqual(expect.objectContaining({ kind: "unsupported" }));
  });

  it("uses the detected image media type for preview data URLs", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("image/svg+xml", pngHeader(48, 32));

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "misleading-type.png",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "image",
        contentType: "image/svg+xml",
        dataUrl: expect.stringMatching(/^data:image\/png;base64,/u),
      }),
    );
    expect(preview.dataUrl).not.toContain("image/svg+xml");
  });

  it("prefers image byte signatures over conflicting provider content types", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("image/png", jpegHeader(48, 32));

    const preview = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "extensionless",
    });

    expect(preview).toEqual(
      expect.objectContaining({
        kind: "image",
        contentType: "image/png",
        dataUrl: expect.stringMatching(/^data:image\/jpeg;base64,/u),
      }),
    );
  });

  it("recognizes JPEG dimensions after bounded metadata segments", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("image/jpeg", jpegHeaderWithMetadataSegment(72, 44));
    mockPreviewObject("image/jpeg", jpegHeaderWithRestartMarker(96, 54));
    mockPreviewObject("image/jpeg", jpegHeaderWithPaddingBytes(88, 50));

    const jpeg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "metadata-first.jpg",
    });
    const restart = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "restart-marker.jpg",
    });
    const padded = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "padded-marker.jpg",
    });

    expect(jpeg.kind).toBe("image");
    expect(restart.kind).toBe("image");
    expect(padded.kind).toBe("image");
  });

  it("recognizes lossy and lossless WebP dimensions before rendering previews", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("image/webp", webpLossyHeader(64, 40));
    mockPreviewObject("image/webp", webpLosslessHeader(80, 48));

    const lossy = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "lossy.webp",
    });
    const lossless = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "lossless.webp",
    });

    expect(lossy.kind).toBe("image");
    expect(lossless.kind).toBe("image");
  });

  it("falls back for malformed or zero-dimension image headers", async () => {
    const adapter = await createAdapter();
    const malformedWebp = webpHeader(48, 32);
    malformedWebp.write("VP8Z", 12, "ascii");
    mockPreviewObject("image/png", Buffer.from("not-a-png"));
    mockPreviewObject("image/png", pngHeader(0, 32));
    mockPreviewObject("image/gif", Buffer.from("GIF"));
    mockPreviewObject("image/jpeg", Buffer.from("not-a-jpeg"));
    mockPreviewObject("image/jpeg", jpegScanStartHeader());
    mockPreviewObject("image/jpeg", truncatedJpegSegmentHeader());
    mockPreviewObject("image/jpeg", malformedJpegSegmentHeader());
    mockPreviewObject("image/jpeg", shortJpegStartOfFrameHeader());
    mockPreviewObject("image/webp", malformedWebpSignature());
    mockPreviewObject("image/webp", malformedWebp);

    const invalidPng = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "bad-signature.png",
    });
    const png = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "zero.png",
    });
    const gif = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "short.gif",
    });
    const invalidJpeg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "bad-signature.jpg",
    });
    const jpeg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "scan-stop.jpg",
    });
    const truncatedJpeg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "truncated-segment.jpg",
    });
    const malformedJpeg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "bad-segment.jpg",
    });
    const shortStartOfFrameJpeg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "short-sof.jpg",
    });
    const badWebpSignature = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "bad-signature.webp",
    });
    const webp = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "unknown.webp",
    });

    for (const preview of [
      invalidPng,
      png,
      gif,
      invalidJpeg,
      jpeg,
      truncatedJpeg,
      malformedJpeg,
      shortStartOfFrameJpeg,
      badWebpSignature,
      webp,
    ]) {
      expect(preview).toEqual(
        expect.objectContaining({
          kind: "unsupported",
          message: "Unsupported image preview format. Download the object to inspect it.",
        }),
      );
    }
  });

  it("lists recursively across continuation tokens", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        Contents: [{ Key: "logs/a.txt", Size: 1 }],
        NextContinuationToken: "next",
      })
      .mockResolvedValueOnce({
        Contents: [{ Key: "logs/b.txt", Size: 2 }],
      });

    const keys = [];
    for await (const object of adapter.listObjectsRecursive(
      "conn" as ConnectionId,
      "bucket",
      "logs/",
    )) {
      keys.push(object.key);
    }

    expect(keys).toEqual(["logs/a.txt", "logs/b.txt"]);
  });

  it("normalizes recursive list identity before provider reads", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      Contents: [{ Key: " prefix/a.txt", Size: 1 }],
    });

    const keys = [];
    for await (const object of adapter.listObjectsRecursive(
      " conn " as ConnectionId,
      " bucket ",
      " prefix/",
    )) {
      keys.push(object.key);
    }

    expect(keys).toEqual([" prefix/a.txt"]);
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("ListObjectsV2Command");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Prefix: " prefix/",
      }),
    );
  });

  it("rejects malformed recursive list identity before provider reads", async () => {
    const adapter = await createAdapter();

    await expect(
      collectRecursive(adapter.listObjectsRecursive(" " as ConnectionId, "bucket", "logs/")),
    ).rejects.toThrow("Connection id must not be empty.");
    await expect(
      collectRecursive(
        adapter.listObjectsRecursive("conn" as ConnectionId, null as unknown as string, "logs/"),
      ),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      collectRecursive(
        adapter.listObjectsRecursive("conn" as ConnectionId, "bucket", 123 as unknown as string),
      ),
    ).rejects.toThrow("Prefix must be a string.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("stops recursive listing when provider continuation tokens are malformed", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        Contents: [{ Key: "logs/a.txt", Size: 1 }],
        NextContinuationToken: 123,
      })
      .mockResolvedValueOnce({
        Contents: [{ Key: "logs/b.txt", Size: 2 }],
      });

    const keys = [];
    for await (const object of adapter.listObjectsRecursive(
      "conn" as ConnectionId,
      "bucket",
      "logs/",
    )) {
      keys.push(object.key);
    }

    expect(keys).toEqual(["logs/a.txt"]);
    expect(awsMock.send).toHaveBeenCalledTimes(1);
  });

  it("continues recursive listing across pages without object rows", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        NextContinuationToken: "next",
      })
      .mockResolvedValueOnce({
        Contents: [{ Key: "logs/final.txt", Size: 5 }],
      });

    const keys = [];
    for await (const object of adapter.listObjectsRecursive(
      "conn" as ConnectionId,
      "bucket",
      "logs/",
    )) {
      keys.push(object.key);
    }

    expect(keys).toEqual(["logs/final.txt"]);
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Prefix: "logs/",
        ContinuationToken: "next",
      }),
    );
  });

  it("keeps recursive list rows when provider timestamps are malformed", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      Contents: [
        { Size: 9 },
        { Key: "", Size: 1 },
        {
          Key: "logs/bad-string.txt",
          Size: "1" as unknown as number,
          ETag: " \t ",
          LastModified: "not-a-date" as unknown as Date,
        },
        { Key: "logs/bad-date.txt", Size: Number.NaN, LastModified: new Date(Number.NaN) },
        { Key: "logs/good.txt", LastModified: new Date("2026-06-06T00:00:00.000Z") },
      ],
    });

    const rows = [];
    for await (const object of adapter.listObjectsRecursive(
      "conn" as ConnectionId,
      "bucket",
      "logs/",
    )) {
      rows.push([object.key, object.size, object.etag, object.lastModified]);
    }

    expect(rows).toEqual([
      ["logs/bad-string.txt", undefined, undefined, undefined],
      ["logs/bad-date.txt", undefined, undefined, undefined],
      ["logs/good.txt", undefined, undefined, "2026-06-06T00:00:00.000Z"],
    ]);
  });

  it("passes abort signals through recursive listing SDK calls", async () => {
    const adapter = await createAdapter();
    const controller = new AbortController();
    awsMock.send.mockResolvedValueOnce({
      Contents: [{ Key: "logs/a.txt", Size: 1 }],
    });

    const keys = [];
    for await (const object of adapter.listObjectsRecursive(
      "conn" as ConnectionId,
      "bucket",
      "logs/",
      { abortSignal: controller.signal },
    )) {
      keys.push(object.key);
    }

    expect(keys).toEqual(["logs/a.txt"]);
    expect(awsMock.send.mock.calls[0]?.[1]).toEqual({ abortSignal: controller.signal });
  });

  it("stops recursive listing before requests when already aborted", async () => {
    const adapter = await createAdapter();
    const controller = new AbortController();
    controller.abort();

    const keys = [];
    for await (const object of adapter.listObjectsRecursive(
      "conn" as ConnectionId,
      "bucket",
      "logs/",
      { abortSignal: controller.signal },
    )) {
      keys.push(object.key);
    }

    expect(keys).toEqual([]);
    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("stops recursive listing between yielded rows when aborted", async () => {
    const adapter = await createAdapter();
    const controller = new AbortController();
    awsMock.send.mockResolvedValueOnce({
      Contents: [
        { Key: "logs/a.txt", Size: 1 },
        { Key: "logs/b.txt", Size: 2 },
      ],
    });

    const keys = [];
    for await (const object of adapter.listObjectsRecursive(
      "conn" as ConnectionId,
      "bucket",
      "logs/",
      { abortSignal: controller.signal },
    )) {
      keys.push(object.key);
      controller.abort();
    }

    expect(keys).toEqual(["logs/a.txt"]);
  });

  it("stops recursive listing before fetching the next page when aborted after a page", async () => {
    const adapter = await createAdapter();
    const controller = new AbortController();
    awsMock.send
      .mockResolvedValueOnce({
        Contents: [{ Key: "logs/a.txt", Size: 1 }],
        NextContinuationToken: "next",
      })
      .mockResolvedValueOnce({
        Contents: [{ Key: "logs/b.txt", Size: 2 }],
      });

    const keys = [];
    for await (const object of adapter.listObjectsRecursive(
      "conn" as ConnectionId,
      "bucket",
      "logs/",
      { abortSignal: controller.signal },
    )) {
      keys.push(object.key);
      controller.abort();
    }

    expect(keys).toEqual(["logs/a.txt"]);
    expect(awsMock.send).toHaveBeenCalledTimes(1);
  });

  it("batches deletes and encodes copy metadata operations", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValue({});

    const deleteOutcomes = await adapter.deleteObjects(
      "conn" as ConnectionId,
      "bucket",
      Array.from({ length: 1001 }, (_, index) => `key-${index}`),
    );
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

    expect(awsMock.send.mock.calls[0]?.[0]?.input.Delete.Objects).toHaveLength(1000);
    expect(awsMock.send.mock.calls[1]?.[0]?.input.Delete.Objects).toHaveLength(1);
    expect(deleteOutcomes).toHaveLength(1001);
    expect(deleteOutcomes[0]).toEqual(
      expect.objectContaining({ key: "key-0", status: "succeeded" }),
    );
    expect(awsMock.send.mock.calls[2]?.[0]?.input.CopySource).toBe("bucket/folder/a%20b.txt");
    expect(awsMock.send.mock.calls[2]?.[0]?.input.TaggingDirective).toBe("COPY");
    expect(awsMock.send.mock.calls[3]?.[0]?.input.MetadataDirective).toBe("REPLACE");
    expect(awsMock.send.mock.calls[3]?.[0]?.input.TaggingDirective).toBe("COPY");
    expect(awsMock.send.mock.calls[3]?.[0]?.input.ContentDisposition).toBe(
      'attachment; filename="manifest.json"',
    );
    expect(awsMock.send.mock.calls[3]?.[0]?.input.ContentEncoding).toBe("gzip");
    expect(awsMock.send.mock.calls[3]?.[0]?.input.CacheControl).toBe("max-age=3600");
    expect(awsMock.send.mock.calls[3]?.[0]?.input.StorageClass).toBe("STANDARD");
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
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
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
    expect(awsMock.send.mock.calls[0]?.[0]?.input.Metadata).toEqual({ owner: "ops" });
  });

  it("uses client-side object copies for Cloudflare R2 single-part copy requests", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "cloudflare-r2",
        endpoint: "https://account.r2.cloudflarestorage.com",
        region: "auto",
      },
    );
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

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "api/meta.json",
      destinationBucket: "bucket",
      destinationKey: "api/meta2.json",
    });
    await adapter.rewriteMetadata({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "api/meta2.json",
      userMetadata: { owner: "ops" },
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "GetObjectCommand",
      "PutObjectCommand",
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta.json",
    });
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual(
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
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta2.json",
    });
    expect(awsMock.send.mock.calls[3]?.[0]?.input).toEqual(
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

  it("preserves source headers during Cloudflare R2 client-side copy", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "cloudflare-r2",
        endpoint: "https://account.r2.cloudflarestorage.com",
        region: "auto",
      },
    );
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

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "api/meta.json",
      destinationBucket: "bucket",
      destinationKey: "api/meta2.json",
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta.json",
    });
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual({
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

  it("drops malformed source headers during Cloudflare R2 client-side copy", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "cloudflare-r2",
        endpoint: "https://account.r2.cloudflarestorage.com",
        region: "auto",
      },
    );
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

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "api/meta.json",
      destinationBucket: "bucket",
      destinationKey: "api/meta2.json",
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual({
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

  it("uses source and destination bucket clients for Cloudflare R2 cross-bucket client-side copies", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "cloudflare-r2",
        endpoint: "https://account.r2.cloudflarestorage.com",
        region: "auto",
        bucketRegions: {
          source: "auto",
          dest: "auto",
        },
      },
    );
    const body = Readable.from(["{}"]);
    awsMock.send
      .mockResolvedValueOnce({
        Body: body,
        ContentLength: 2,
        ContentType: "application/json",
      })
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "source",
      sourceKey: "api/meta.json",
      destinationBucket: "dest",
      destinationKey: "api/meta2.json",
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({
      Bucket: "source",
      Key: "api/meta.json",
    });
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "dest",
        Key: "api/meta2.json",
        Body: body,
        ContentLength: 2,
        ContentType: "application/json",
      }),
    );
    expect(awsMock.clientConfigs).toHaveLength(2);
  });

  it("falls back to client-side copy when custom providers report unsupported tag-copy fields", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "custom",
        endpoint: "https://objects.example",
        region: "auto",
      },
    );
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
    const adapter = await createAdapter(
      {},
      {
        provider: "custom",
        endpoint: "https://objects.example",
        region: "auto",
      },
    );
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
    const adapter = await createAdapter(
      {},
      {
        provider: "custom",
        endpoint: "https://objects.example",
        region: "auto",
      },
    );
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

  it("falls back to client-side metadata rewrite when custom providers still reject headerless tag-copy", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    const body = Readable.from(["{}"]);
    const unsupported = Object.assign(new Error("x-amz-tagging-directive is not supported"), {
      Code: "NotImplemented",
    });
    const unsupportedHeaderlessCopy = Object.assign(new Error("CopyObject is not implemented"), {
      Code: "NotImplemented",
    });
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
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    const body = Readable.from(["{}"]);
    const unsupported = Object.assign(new Error("x-amz-tagging-directive is not supported"), {
      Code: "NotImplemented",
    });
    const unsupportedHeaderlessCopy = Object.assign(new Error("CopyObject is not implemented"), {
      Code: "NotImplemented",
    });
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

  it("uses client-side metadata rewrite for Cloudflare R2", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "cloudflare-r2",
        endpoint: "https://account.r2.cloudflarestorage.com",
        region: "auto",
      },
    );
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

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta.json",
    });
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual({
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

  it("derives R2 tag-copy capabilities from custom Cloudflare R2 endpoints", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "custom",
        endpoint: "https://account.eu.r2.cloudflarestorage.com",
        region: "auto",
      },
    );
    const body = Readable.from(["{}"]);
    awsMock.send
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
    await expect(
      adapter.getTags("conn" as ConnectionId, "bucket", "api/meta2.json"),
    ).rejects.toThrow("Object tags are not supported by this provider.");

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta.json",
    });
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual(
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

  it("retries copy without tag preservation when a custom endpoint rejects tag-copy headers", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    const unsupported = Object.assign(new Error("x-amz-tagging-directive is not supported"), {
      Code: "NotImplemented",
    });
    awsMock.send.mockRejectedValueOnce(unsupported).mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "api/meta.json",
      destinationBucket: "bucket",
      destinationKey: "api/meta2.json",
    });

    expect(awsMock.send).toHaveBeenCalledTimes(2);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ TaggingDirective: "COPY" }),
    );
    expect(awsMock.send.mock.calls[1]?.[0]?.constructor.name).toBe("CopyObjectCommand");
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: "api/meta2.json",
        CopySource: "bucket/api/meta.json",
        MetadataDirective: "COPY",
      }),
    );
    expect(awsMock.send.mock.calls[1]?.[0]?.input).not.toHaveProperty("TaggingDirective");
  });

  it("falls back to client-side copy when a custom endpoint still rejects headerless tag-copy", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    const body = Readable.from(["hello"]);
    const unsupported = Object.assign(new Error("x-amz-tagging-directive is not supported"), {
      Code: "NotImplemented",
    });
    const unsupportedHeaderlessCopy = Object.assign(new Error("CopyObject is not implemented"), {
      Code: "NotImplemented",
    });
    awsMock.send
      .mockRejectedValueOnce(unsupported)
      .mockRejectedValueOnce(unsupportedHeaderlessCopy)
      .mockResolvedValueOnce({
        Body: body,
        ContentLength: 5,
        ContentType: "text/plain",
        Metadata: { env: "test" },
      })
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "source",
      sourceKey: "api/meta.txt",
      destinationBucket: "dest",
      destinationKey: "api/meta2.txt",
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
      Bucket: "source",
      Key: "api/meta.txt",
    });
    expect(awsMock.send.mock.calls[3]?.[0]?.input).toEqual(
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
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    const body = Readable.from(["{}"]);
    const unsupportedTagCopy = Object.assign(
      new Error("x-amz-tagging-directive is not supported"),
      { Code: "NotImplemented" },
    );
    const unsupportedCopy = Object.assign(new Error("CopyObject is not implemented"), {
      Code: "NotImplemented",
    });
    awsMock.send
      .mockRejectedValueOnce(unsupportedTagCopy)
      .mockRejectedValueOnce(unsupportedCopy)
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
      "CopyObjectCommand",
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta.json",
    });
    expect(awsMock.send.mock.calls[3]?.[0]?.input).toEqual(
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

  it("reads nested provider error details before retrying tag-copy requests", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    const unsupported = Object.assign(new Error("NotImplemented"), {
      $response: {
        body: "<Error><Code>NotImplemented</Code><Header>x-amz-tagging-directive</Header><Value>COPY</Value></Error>",
      },
    });
    awsMock.send.mockRejectedValueOnce(unsupported).mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "api/meta.json",
      destinationBucket: "bucket",
      destinationKey: "api/meta2.json",
    });

    expect(awsMock.send).toHaveBeenCalledTimes(2);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ TaggingDirective: "COPY" }),
    );
    expect(awsMock.send.mock.calls[1]?.[0]?.constructor.name).toBe("CopyObjectCommand");
    expect(awsMock.send.mock.calls[1]?.[0]?.input).not.toHaveProperty("TaggingDirective");
  });

  it("handles cyclic provider error details when detecting unsupported tag-copy", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    const unsupported = {
      Code: "NotImplemented",
      Header: "x-amz-tagging-directive",
      Value: "COPY",
      retryable: false,
      attempts: 1,
      diagnostic: { envelope: { provider: { response: { detail: { truncated: true } } } } },
      nested: {} as Record<string, unknown>,
    };
    unsupported.nested.self = unsupported;
    awsMock.send.mockRejectedValueOnce(unsupported).mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "api/meta.json",
      destinationBucket: "bucket",
      destinationKey: "api/meta2.json",
    });

    expect(awsMock.send).toHaveBeenCalledTimes(2);
    expect(awsMock.send.mock.calls[1]?.[0]?.constructor.name).toBe("CopyObjectCommand");
    expect(awsMock.send.mock.calls[1]?.[0]?.input).not.toHaveProperty("TaggingDirective");
  });

  it("surfaces headerless copy retry failures unrelated to tag-copy support", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    const unsupported = Object.assign(new Error("x-amz-tagging-directive is not supported"), {
      Code: "NotImplemented",
    });
    awsMock.send
      .mockRejectedValueOnce(unsupported)
      .mockRejectedValueOnce(new Error("Access denied"));

    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "source",
        sourceKey: "api/meta.txt",
        destinationBucket: "dest",
        destinationKey: "api/meta2.txt",
      }),
    ).rejects.toThrow("Access denied");

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "CopyObjectCommand",
      "CopyObjectCommand",
    ]);
  });

  it("falls back directly when a provider reports tag-copy rejection without a request header", async () => {
    const { S3Client } = await import("@aws-sdk/client-s3");
    const fallback = vi.fn(async () => undefined);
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

  it("retries copy when a provider returns a string tag-copy rejection", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    awsMock.send
      .mockRejectedValueOnce("x-amz-tagging-directive is not supported")
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "api/meta.json",
      destinationBucket: "bucket",
      destinationKey: "api/meta2.json",
    });

    expect(awsMock.send).toHaveBeenCalledTimes(2);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ TaggingDirective: "COPY" }),
    );
    expect(awsMock.send.mock.calls[1]?.[0]?.input).not.toHaveProperty("TaggingDirective");
  });

  it("does not retry copy failures that are unrelated to tag-copy support", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
    );
    awsMock.send.mockRejectedValueOnce(new Error("Access denied"));

    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "bucket",
        sourceKey: "api/meta.json",
        destinationBucket: "bucket",
        destinationKey: "api/meta2.json",
      }),
    ).rejects.toThrow("Access denied");

    expect(awsMock.send).toHaveBeenCalledTimes(1);
  });

  it("keeps tag-copy directives for custom endpoints that are blank or unparseable", async () => {
    const blankEndpointAdapter = await createAdapter({}, { provider: "custom", endpoint: " " });
    const malformedEndpointAdapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "::::" },
    );
    awsMock.send.mockResolvedValue({});

    for (const adapter of [blankEndpointAdapter, malformedEndpointAdapter]) {
      await adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "bucket",
        sourceKey: "api/meta.json",
        destinationBucket: "bucket",
        destinationKey: "api/meta2.json",
      });
    }

    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({ TaggingDirective: "COPY" }),
    );
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual(
      expect.objectContaining({ TaggingDirective: "COPY" }),
    );
  });

  it("streams Cloudflare R2 copies even when the size crosses the multipart threshold", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "cloudflare-r2",
        endpoint: "https://account.r2.cloudflarestorage.com",
        region: "auto",
      },
      undefined,
      { multipartCopyThresholdBytes: 1 },
    );
    const body = Readable.from(["{}"]);
    awsMock.send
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
      size: 2,
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta.json",
    });
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual(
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

  it("streams Cloudflare R2 copies with an empty metadata map when source metadata is absent", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "cloudflare-r2",
        endpoint: "https://account.r2.cloudflarestorage.com",
        region: "auto",
      },
    );
    const body = Readable.from(["{}"]);
    awsMock.send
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
      size: 2,
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[1]?.[0]?.input).toEqual(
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

  it("rejects invalid metadata rewrite keys before SDK copy", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.rewriteMetadata({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "manifest.json",
        userMetadata: { "x-amz-meta-owner": "ops", Owner: "platform" },
      }),
    ).rejects.toThrow("User metadata keys are case-insensitive and must be unique");

    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("rejects archive metadata rewrites before constructing SDK clients", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.rewriteMetadata({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "archive.bin",
        storageClass: "DEEP_ARCHIVE",
        userMetadata: {},
      }),
    ).rejects.toThrow("restored first");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("rejects malformed metadata rewrite maps before SDK copy", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.rewriteMetadata({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "manifest.json",
        userMetadata: ["owner=ops"] as unknown as Record<string, string>,
      }),
    ).rejects.toThrow("User metadata must be an object.");
    await expect(
      adapter.rewriteMetadata({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "manifest.json",
        userMetadata: { owner: 123 as unknown as string },
      }),
    ).rejects.toThrow("User metadata values must be strings.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("rejects malformed metadata rewrite identity before SDK copy", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.rewriteMetadata({
        connectionId: " " as ConnectionId,
        bucket: "bucket",
        key: "manifest.json",
        userMetadata: {},
      }),
    ).rejects.toThrow("Connection id must not be empty.");
    await expect(
      adapter.rewriteMetadata({
        connectionId: "conn" as ConnectionId,
        bucket: [] as unknown as string,
        key: "manifest.json",
        userMetadata: {},
      }),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      adapter.rewriteMetadata({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "",
        userMetadata: {},
      }),
    ).rejects.toThrow("Object key must not be empty.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("normalizes copy identity before SDK copy", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValue({});

    await adapter.copyObject({
      connectionId: " conn " as ConnectionId,
      sourceBucket: " source ",
      sourceKey: " folder/source.txt ",
      destinationBucket: " dest ",
      destinationKey: " folder/copy.txt ",
    });

    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("CopyObjectCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "dest",
        Key: " folder/copy.txt ",
        CopySource: "source/%20folder/source.txt%20",
      }),
    );
  });

  it("normalizes upload identity before SDK put object", async () => {
    const adapter = await createAdapter();
    const controller = new AbortController();
    const body = Readable.from(["hello"]);
    awsMock.send.mockResolvedValue({});

    await adapter.putObject({
      connectionId: " conn " as ConnectionId,
      bucket: " bucket ",
      key: " folder/upload.txt ",
      body,
      size: 5,
      abortSignal: controller.signal,
    });

    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("PutObjectCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: " folder/upload.txt ",
      Body: body,
      ContentLength: 5,
    });
    expect(awsMock.send.mock.calls[0]?.[1]).toEqual({ abortSignal: controller.signal });
  });

  it("allows uploads without a known content length", async () => {
    const adapter = await createAdapter();
    const body = Readable.from(["hello"]);
    awsMock.send.mockResolvedValue({});

    await adapter.putObject({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "streamed.txt",
      body,
    });

    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("PutObjectCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "streamed.txt",
      Body: body,
      ContentLength: undefined,
    });
  });

  it("rejects malformed upload bodies and sizes before SDK put object", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.putObject({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "upload.txt",
        body: "not-stream" as unknown as Readable,
      }),
    ).rejects.toThrow("Upload body must be a readable stream.");
    await expect(
      adapter.putObject({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "upload.txt",
        body: Readable.from(["hello"]),
        size: -1,
      }),
    ).rejects.toThrow("Upload size must be a non-negative number.");
    await expect(
      adapter.putObject({
        connectionId: "conn" as ConnectionId,
        bucket: "bucket",
        key: "upload.txt",
        body: Readable.from(["hello"]),
        size: Number.NaN,
      }),
    ).rejects.toThrow("Upload size must be a non-negative number.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("rejects malformed copy identity before SDK copy", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.copyObject({
        connectionId: " " as ConnectionId,
        sourceBucket: "source",
        sourceKey: "source.txt",
        destinationBucket: "dest",
        destinationKey: "copy.txt",
      }),
    ).rejects.toThrow("Connection id must not be empty.");
    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: [] as unknown as string,
        sourceKey: "source.txt",
        destinationBucket: "dest",
        destinationKey: "copy.txt",
      }),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "source",
        sourceKey: "",
        destinationBucket: "dest",
        destinationKey: "copy.txt",
      }),
    ).rejects.toThrow("Object key must not be empty.");
    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "source",
        sourceKey: "source.txt",
        destinationBucket: null as unknown as string,
        destinationKey: "copy.txt",
      }),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "source",
        sourceKey: "source.txt",
        destinationBucket: "dest",
        destinationKey: "",
      }),
    ).rejects.toThrow("Object key must not be empty.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("uses the remembered destination bucket region for cross-bucket copy requests", async () => {
    const adapter = await createAdapter(
      {},
      {
        region: "us-east-1",
        bucketRegions: {
          source: "us-west-2",
          dest: "eu-central-1",
        },
      },
    );
    awsMock.send.mockResolvedValue({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "source",
      sourceKey: "object.txt",
      destinationBucket: "dest",
      destinationKey: "object.txt",
    });

    expect(awsMock.clientConfigs).toHaveLength(1);
    expect(awsMock.clientConfigs[0]).toEqual(expect.objectContaining({ region: "eu-central-1" }));
    expect(awsMock.sendClientConfigs[0]).toEqual(
      expect.objectContaining({ region: "eu-central-1" }),
    );
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "dest",
        Key: "object.txt",
        CopySource: "source/object.txt",
      }),
    );
  });

  it("normalizes delete identity before SDK delete", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({});

    const outcomes = await adapter.deleteObjects(" conn " as ConnectionId, " bucket ", [
      " a.txt ",
      "folder/b.txt",
    ]);

    expect(outcomes).toEqual([
      {
        key: " a.txt ",
        status: "succeeded",
        message: "Deleted current version.",
      },
      {
        key: "folder/b.txt",
        status: "succeeded",
        message: "Deleted current version.",
      },
    ]);
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("DeleteObjectsCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Delete: {
          Objects: [{ Key: " a.txt " }, { Key: "folder/b.txt" }],
          Quiet: false,
        },
      }),
    );
  });

  it("rejects malformed delete identity before SDK delete", async () => {
    const adapter = await createAdapter();

    await expect(adapter.deleteObjects(" " as ConnectionId, "bucket", ["a.txt"])).rejects.toThrow(
      "Connection id must not be empty.",
    );
    await expect(
      adapter.deleteObjects("conn" as ConnectionId, {} as unknown as string, ["a.txt"]),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      adapter.deleteObjects("conn" as ConnectionId, "bucket", "a.txt" as unknown as string[]),
    ).rejects.toThrow("Delete keys must be an array.");
    await expect(adapter.deleteObjects("conn" as ConnectionId, "bucket", [])).rejects.toThrow(
      "Delete keys must not be empty.",
    );
    await expect(
      adapter.deleteObjects("conn" as ConnectionId, "bucket", [123 as unknown as string]),
    ).rejects.toThrow("Object key must be a string.");
    await expect(adapter.deleteObjects("conn" as ConnectionId, "bucket", [""])).rejects.toThrow(
      "Object key must not be empty.",
    );

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("returns per-key outcomes for partial delete batch errors", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      Errors: [
        {
          Key: "blocked.txt",
          Code: "AccessDenied",
          Message: "Access denied",
        },
      ],
    });

    const outcomes = await adapter.deleteObjects("conn" as ConnectionId, "bucket", [
      "ok.txt",
      "blocked.txt",
    ]);

    expect(outcomes).toEqual([
      expect.objectContaining({
        key: "ok.txt",
        status: "succeeded",
      }),
      expect.objectContaining({
        key: "blocked.txt",
        status: "failed",
        error: expect.objectContaining({
          category: "access-denied",
          hint: expect.stringContaining("s3:DeleteObject"),
        }),
      }),
    ]);
  });

  it("ignores malformed delete batch errors that do not identify a key", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      Errors: [
        {
          Code: "AccessDenied",
          Message: "Missing key in provider error",
        },
        {
          Key: 123,
          Code: "AccessDenied",
          Message: "Non-string key in provider error",
        },
      ],
    });

    const outcomes = await adapter.deleteObjects("conn" as ConnectionId, "bucket", [
      "first.txt",
      "second.txt",
    ]);

    expect(outcomes).toEqual([
      {
        key: "first.txt",
        status: "succeeded",
        message: "Deleted current version.",
      },
      {
        key: "second.txt",
        status: "succeeded",
        message: "Deleted current version.",
      },
    ]);
  });

  it("falls back for malformed delete batch error messages", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      Errors: [
        {
          Key: "blocked.txt",
          Code: 123,
          Message: ["bad"],
        },
      ],
    });

    const outcomes = await adapter.deleteObjects("conn" as ConnectionId, "bucket", [
      "ok.txt",
      "blocked.txt",
    ]);

    expect(outcomes).toEqual([
      expect.objectContaining({
        key: "ok.txt",
        status: "succeeded",
      }),
      expect.objectContaining({
        key: "blocked.txt",
        status: "failed",
        message: "Delete failed for blocked.txt.",
      }),
    ]);
  });

  it("passes abort signals through write operation SDK calls", async () => {
    const adapter = await createAdapter();
    const controller = new AbortController();
    awsMock.send.mockResolvedValue({});

    await adapter.deleteObjects("conn" as ConnectionId, "bucket", ["a.txt"], {
      abortSignal: controller.signal,
    });
    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "a.txt",
      destinationBucket: "bucket",
      destinationKey: "b.txt",
      abortSignal: controller.signal,
    });
    await adapter.rewriteMetadata({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "b.txt",
      userMetadata: {},
      abortSignal: controller.signal,
    });

    expect(awsMock.send.mock.calls[0]?.[1]).toEqual({ abortSignal: controller.signal });
    expect(awsMock.send.mock.calls[1]?.[1]).toEqual({ abortSignal: controller.signal });
    expect(awsMock.send.mock.calls[2]?.[1]).toEqual({ abortSignal: controller.signal });
  });

  it("uses multipart copy for objects above the single-copy limit", async () => {
    const adapter = await createAdapter(
      {},
      {
        region: "us-east-1",
        bucketRegions: {
          source: "us-west-2",
          dest: "eu-central-1",
        },
      },
    );
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: " application/octet-stream ",
        ContentDisposition: " \t ",
        ContentEncoding: "\tgzip\t",
        CacheControl: " max-age=3600 ",
        Metadata: { " env ": "prod", Env: "stage", bad: 123, empty: "", " ": "ignored" },
      })
      .mockResolvedValueOnce({
        TagSet: [
          { Key: "team", Value: "platform" },
          { Key: "empty" },
          { Key: 123 as unknown as string, Value: "ignored" },
          { Key: "bad-value", Value: 123 as unknown as string },
        ],
      })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-1"' } })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-2"' } })
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: " conn " as ConnectionId,
      sourceBucket: " source ",
      sourceKey: " large.bin ",
      destinationBucket: " dest ",
      destinationKey: " copy.bin ",
      size: 6 * 1024 * 1024 * 1024,
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
      "UploadPartCopyCommand",
      "UploadPartCopyCommand",
      "CompleteMultipartUploadCommand",
    ]);
    expect(awsMock.clientConfigs).toEqual([
      expect.objectContaining({ region: "eu-central-1" }),
      expect.objectContaining({ region: "us-west-2" }),
    ]);
    expect(awsMock.sendClientConfigs).toEqual([
      expect.objectContaining({ region: "us-west-2" }),
      expect.objectContaining({ region: "us-west-2" }),
      expect.objectContaining({ region: "eu-central-1" }),
      expect.objectContaining({ region: "eu-central-1" }),
      expect.objectContaining({ region: "eu-central-1" }),
      expect.objectContaining({ region: "eu-central-1" }),
    ]);
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "source",
        Key: " large.bin ",
      }),
    );
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "dest",
        Key: " copy.bin ",
        ContentType: "application/octet-stream",
        ContentDisposition: undefined,
        ContentEncoding: "gzip",
        CacheControl: "max-age=3600",
        Metadata: { empty: "", env: "prod" },
        Tagging: "team=platform&empty=",
      }),
    );
    expect(awsMock.send.mock.calls[3]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "dest",
        Key: " copy.bin ",
        CopySource: "source/%20large.bin%20",
      }),
    );
    expect(awsMock.send.mock.calls[3]?.[0]?.input.CopySourceRange).toBe("bytes=0-5368709119");
    expect(awsMock.send.mock.calls[4]?.[0]?.input.CopySourceRange).toBe(
      "bytes=5368709120-6442450943",
    );
    expect(awsMock.send.mock.calls[5]?.[0]?.input.MultipartUpload.Parts).toEqual([
      { ETag: '"part-1"', PartNumber: 1 },
      { ETag: '"part-2"', PartNumber: 2 },
    ]);
  });

  it("reuses the destination client for same-bucket multipart copy", async () => {
    const adapter = await createAdapter(
      {},
      {
        region: "us-east-1",
        bucketRegions: {
          bucket: "eu-west-1",
        },
      },
    );
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "application/octet-stream",
        Metadata: { env: "prod" },
      })
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-1"' } })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-2"' } })
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "large.bin",
      destinationBucket: "bucket",
      destinationKey: "copy.bin",
      size: 6 * 1024 * 1024 * 1024,
    });

    expect(awsMock.clientConfigs).toEqual([expect.objectContaining({ region: "eu-west-1" })]);
    expect(awsMock.sendClientConfigs).toEqual([
      expect.objectContaining({ region: "eu-west-1" }),
      expect.objectContaining({ region: "eu-west-1" }),
      expect.objectContaining({ region: "eu-west-1" }),
      expect.objectContaining({ region: "eu-west-1" }),
      expect.objectContaining({ region: "eu-west-1" }),
      expect.objectContaining({ region: "eu-west-1" }),
    ]);
    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
      "UploadPartCopyCommand",
      "UploadPartCopyCommand",
      "CompleteMultipartUploadCommand",
    ]);
    expect(awsMock.send.mock.calls[3]?.[0]?.input.CopySource).toBe("bucket/large.bin");
  });

  it("allows integration tests to lower the multipart copy threshold", async () => {
    const adapter = await createAdapter({}, {}, undefined, { multipartCopyThresholdBytes: 1 });
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "text/plain",
        Metadata: {},
      })
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-1"' } })
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "bucket",
      sourceKey: "small.txt",
      destinationBucket: "bucket",
      destinationKey: "copied-small.txt",
      size: 2,
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
      "UploadPartCopyCommand",
      "CompleteMultipartUploadCommand",
    ]);
    expect(awsMock.send.mock.calls[3]?.[0]?.input.CopySourceRange).toBe("bytes=0-1");
  });

  it("falls back to client-side copy when multipart part copy is unsupported", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
      undefined,
      { multipartCopyThresholdBytes: 1 },
    );
    const body = Readable.from(["{}"]);
    const unsupportedPartCopy = Object.assign(new Error("UploadPartCopy is not implemented"), {
      Code: "NotImplemented",
    });
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "application/json",
        Metadata: { owner: "ops" },
      })
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockRejectedValueOnce(unsupportedPartCopy)
      .mockResolvedValueOnce({})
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
      size: 2,
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
      "UploadPartCopyCommand",
      "AbortMultipartUploadCommand",
      "GetObjectCommand",
      "PutObjectCommand",
    ]);
    expect(awsMock.send.mock.calls[5]?.[0]?.input).toEqual({
      Bucket: "bucket",
      Key: "api/meta.json",
    });
    expect(awsMock.send.mock.calls[6]?.[0]?.input).toEqual(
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

  it("does not fall back to client-side copy for unrelated multipart copy failures", async () => {
    const adapter = await createAdapter(
      {},
      { provider: "custom", endpoint: "https://objects.example" },
      undefined,
      { multipartCopyThresholdBytes: 1 },
    );
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "application/json",
        Metadata: { owner: "ops" },
      })
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockRejectedValueOnce(new Error("Access denied"))
      .mockResolvedValueOnce({});

    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "bucket",
        sourceKey: "api/meta.json",
        destinationBucket: "bucket",
        destinationKey: "api/meta2.json",
        size: 2,
      }),
    ).rejects.toThrow("Access denied");

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
      "UploadPartCopyCommand",
      "AbortMultipartUploadCommand",
    ]);
  });

  it("continues multipart copy without tags when source tag reading fails", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({
        ContentType: "application/octet-stream",
        Metadata: { env: "prod" },
      })
      .mockRejectedValueOnce(new Error("tag read failed"))
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-1"' } })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-2"' } })
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "source",
      sourceKey: "large.bin",
      destinationBucket: "dest",
      destinationKey: "large.bin",
      size: 6 * 1024 * 1024 * 1024,
    });

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
      "UploadPartCopyCommand",
      "UploadPartCopyCommand",
      "CompleteMultipartUploadCommand",
    ]);
    expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "dest",
        Key: "large.bin",
        Metadata: { env: "prod" },
        Tagging: undefined,
      }),
    );
  });

  it("passes abort signals through multipart copy SDK calls", async () => {
    const adapter = await createAdapter();
    const controller = new AbortController();
    awsMock.send
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-1"' } })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: '"part-2"' } })
      .mockResolvedValueOnce({});

    await adapter.copyObject({
      connectionId: "conn" as ConnectionId,
      sourceBucket: "source",
      sourceKey: "large.bin",
      destinationBucket: "dest",
      destinationKey: "large.bin",
      size: 6 * 1024 * 1024 * 1024,
      abortSignal: controller.signal,
    });

    expect(awsMock.send.mock.calls.map((call) => call[1])).toEqual([
      { abortSignal: controller.signal },
      { abortSignal: controller.signal },
      { abortSignal: controller.signal },
      { abortSignal: controller.signal },
      { abortSignal: controller.signal },
      { abortSignal: controller.signal },
    ]);
  });

  it("fails multipart copy before copying parts when the provider omits the upload id", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({});

    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "source",
        sourceKey: "large.bin",
        destinationBucket: "dest",
        destinationKey: "large.bin",
        size: 6 * 1024 * 1024 * 1024,
      }),
    ).rejects.toThrow("Provider did not return a multipart upload id.");

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
    ]);
  });

  it("fails multipart copy before copying parts when the provider returns a malformed upload id", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: 123 as unknown as string });

    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "source",
        sourceKey: "large.bin",
        destinationBucket: "dest",
        destinationKey: "large.bin",
        size: 6 * 1024 * 1024 * 1024,
      }),
    ).rejects.toThrow("Provider did not return a multipart upload id.");

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
    ]);
  });

  it("aborts multipart copy when a part copy fails", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockRejectedValueOnce(new Error("part failed"))
      .mockResolvedValueOnce({});

    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "source",
        sourceKey: "large.bin",
        destinationBucket: "dest",
        destinationKey: "large.bin",
        size: 6 * 1024 * 1024 * 1024,
      }),
    ).rejects.toThrow("part failed");

    expect(awsMock.send.mock.calls.at(-1)?.[0]?.constructor.name).toBe(
      "AbortMultipartUploadCommand",
    );
  });

  it("aborts multipart copy and keeps the copy error when a copied part has no ETag", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockResolvedValueOnce({ CopyPartResult: {} })
      .mockRejectedValueOnce(new Error("abort failed"));

    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "source",
        sourceKey: "large.bin",
        destinationBucket: "dest",
        destinationKey: "large.bin",
        size: 6 * 1024 * 1024 * 1024,
      }),
    ).rejects.toThrow("Provider did not return an ETag for copied part 1.");

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
      "UploadPartCopyCommand",
      "AbortMultipartUploadCommand",
    ]);
  });

  it("aborts multipart copy when a copied part ETag is malformed", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ TagSet: [] })
      .mockResolvedValueOnce({ UploadId: "upload-1" })
      .mockResolvedValueOnce({ CopyPartResult: { ETag: 123 as unknown as string } })
      .mockResolvedValueOnce({});

    await expect(
      adapter.copyObject({
        connectionId: "conn" as ConnectionId,
        sourceBucket: "source",
        sourceKey: "large.bin",
        destinationBucket: "dest",
        destinationKey: "large.bin",
        size: 6 * 1024 * 1024 * 1024,
      }),
    ).rejects.toThrow("Provider did not return an ETag for copied part 1.");

    expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual([
      "HeadObjectCommand",
      "GetObjectTaggingCommand",
      "CreateMultipartUploadCommand",
      "UploadPartCopyCommand",
      "AbortMultipartUploadCommand",
    ]);
    expect(awsMock.send.mock.calls.at(-1)?.[0]?.input).toEqual(
      expect.objectContaining({ UploadId: "upload-1" }),
    );
  });

  it("normalizes tag read identity before provider reads", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({
      TagSet: [
        { Key: "env", Value: "prod" },
        { Key: "empty", Value: "" },
      ],
    });

    const result = await adapter.getTags(" conn " as ConnectionId, " bucket ", " key ");

    expect(result).toEqual({ empty: "", env: "prod" });
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("GetObjectTaggingCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: " key ",
      }),
    );
  });

  it("treats omitted provider tag sets as empty", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValueOnce({});

    const result = await adapter.getTags("conn" as ConnectionId, "bucket", "key");

    expect(result).toEqual({});
    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("GetObjectTaggingCommand");
  });

  it("ignores malformed provider tag set shapes", async () => {
    const adapter = await createAdapter();
    awsMock.send
      .mockResolvedValueOnce({ TagSet: { Key: "env", Value: "prod" } })
      .mockResolvedValueOnce({
        TagSet: [
          null,
          "bad",
          { Key: " env ", Value: "prod" },
          { Key: "empty" },
          { Key: " ", Value: "ignored" },
          { Key: "bad-value", Value: 123 },
        ],
      });

    const nonArray = await adapter.getTags("conn" as ConnectionId, "bucket", "key");
    const mixed = await adapter.getTags("conn" as ConnectionId, "bucket", "key");

    expect(nonArray).toEqual({});
    expect(mixed).toEqual({ " env ": "prod", empty: "" });
  });

  it("rejects malformed tag read identity before provider reads", async () => {
    const adapter = await createAdapter();

    await expect(adapter.getTags(" " as ConnectionId, "bucket", "key")).rejects.toThrow(
      "Connection id must not be empty.",
    );
    await expect(
      adapter.getTags("conn" as ConnectionId, null as unknown as string, "key"),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(adapter.getTags("conn" as ConnectionId, "bucket", "")).rejects.toThrow(
      "Object key must not be empty.",
    );

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("rejects object tag APIs locally for providers that do not implement them", async () => {
    const adapter = await createAdapter(
      {},
      {
        provider: "cloudflare-r2",
        endpoint: "https://account.r2.cloudflarestorage.com",
        region: "auto",
      },
    );

    await expect(adapter.getTags("conn" as ConnectionId, "bucket", "key")).rejects.toThrow(
      "Object tags are not supported by this provider.",
    );
    await expect(
      adapter.putTags("conn" as ConnectionId, "bucket", "key", { env: "prod" }),
    ).rejects.toThrow("Object tags are not supported by this provider.");

    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("writes and deletes tags through distinct SDK commands", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValue({});

    await adapter.putTags(" conn " as ConnectionId, " bucket ", " key ", { env: "prod" });
    await adapter.putTags("conn" as ConnectionId, "bucket", "key", {});

    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("PutObjectTaggingCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Bucket: "bucket",
        Key: " key ",
      }),
    );
    expect(awsMock.send.mock.calls[1]?.[0]?.constructor.name).toBe("DeleteObjectTaggingCommand");
  });

  it("does not normalize tag keys as user metadata keys before provider writes", async () => {
    const adapter = await createAdapter();
    awsMock.send.mockResolvedValue({});

    await adapter.putTags("conn" as ConnectionId, "bucket", "key", {
      "x-amz-meta-env": "stage",
      env: "prod",
    });

    expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("PutObjectTaggingCommand");
    expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
      expect.objectContaining({
        Tagging: {
          TagSet: [
            { Key: "x-amz-meta-env", Value: "stage" },
            { Key: "env", Value: "prod" },
          ],
        },
      }),
    );
  });

  it("rejects oversized tag sets instead of truncating them", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.putTags(
        "conn" as ConnectionId,
        "bucket",
        "key",
        Object.fromEntries(Array.from({ length: 11 }, (_, index) => [`key${index}`, "value"])),
      ),
    ).rejects.toThrow("at most 10 tags");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("rejects malformed tag maps before provider writes", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.putTags("conn" as ConnectionId, "bucket", "key", ["env=prod"] as unknown as Record<
        string,
        string
      >),
    ).rejects.toThrow("Tags must be an object.");
    await expect(
      adapter.putTags("conn" as ConnectionId, "bucket", "key", {
        env: 123 as unknown as string,
      }),
    ).rejects.toThrow("Tag values must be strings.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("rejects malformed tag write identity before provider writes", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.putTags(" " as ConnectionId, "bucket", "key", { env: "prod" }),
    ).rejects.toThrow("Connection id must not be empty.");
    await expect(
      adapter.putTags("conn" as ConnectionId, {} as unknown as string, "key", { env: "prod" }),
    ).rejects.toThrow("Bucket must be a string.");
    await expect(
      adapter.putTags("conn" as ConnectionId, "bucket", "", { env: "prod" }),
    ).rejects.toThrow("Object key must not be empty.");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("rejects case-insensitive duplicate tag keys before provider writes", async () => {
    const adapter = await createAdapter();

    await expect(
      adapter.putTags("conn" as ConnectionId, "bucket", "key", { Env: "stage", env: "prod" }),
    ).rejects.toThrow("Tag keys are case-insensitive and must be unique");

    expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
    expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });

  it("persists remembered bucket regions without changing the base connection region", async () => {
    const adapter = await createAdapter({}, { region: "us-east-1" });

    await adapter.rememberBucketRegion("conn" as ConnectionId, "bucket", "eu-west-1");

    expect(adapter.configStoreMock.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        region: "us-east-1",
        bucketRegions: {
          bucket: "eu-west-1",
        },
      }),
    );
  });

  it("normalizes remembered bucket regions before persistence", async () => {
    const adapter = await createAdapter({}, { region: "us-east-1" });

    await adapter.rememberBucketRegion(" conn " as ConnectionId, " bucket ", " eu-west-1 ");

    expect(adapter.configStoreMock.findConnection).toHaveBeenCalledWith("conn");
    expect(adapter.configStoreMock.patchConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        region: "us-east-1",
        bucketRegions: {
          bucket: "eu-west-1",
        },
      }),
    );
  });

  it("rejects malformed remembered bucket regions before persistence", async () => {
    const adapter = await createAdapter({}, { region: "us-east-1" });

    await expect(
      adapter.rememberBucketRegion(" " as ConnectionId, "bucket", "eu-west-1"),
    ).rejects.toThrow("Connection id must not be empty");
    await expect(
      adapter.rememberBucketRegion("conn" as ConnectionId, "", "eu-west-1"),
    ).rejects.toThrow("Bucket must not be empty");
    await expect(
      adapter.rememberBucketRegion("conn" as ConnectionId, "bucket", " "),
    ).rejects.toThrow("Region must not be empty");
    await expect(
      adapter.rememberBucketRegion("conn" as ConnectionId, {} as string, "eu-west-1"),
    ).rejects.toThrow("Bucket must be a string");

    expect(adapter.configStoreMock.patchConnection).not.toHaveBeenCalled();
  });

  it("rejects remembered bucket regions when the connection is missing", async () => {
    const adapter = await createAdapter({}, { region: "us-east-1" });
    adapter.configStoreMock.findConnection.mockReturnValue(
      undefined as unknown as ConnectionMetadata,
    );

    await expect(
      adapter.rememberBucketRegion("missing" as ConnectionId, "bucket", "eu-west-1"),
    ).rejects.toThrow("Connection not found.");

    expect(adapter.configStoreMock.patchConnection).not.toHaveBeenCalled();
  });

  it("rejects provider requests before client construction when the connection is missing", async () => {
    const adapter = await createAdapter();
    adapter.configStoreMock.findConnection.mockReturnValue(
      undefined as unknown as ConnectionMetadata,
    );

    await expect(adapter.listBuckets("missing" as ConnectionId)).rejects.toThrow(
      "Connection not found.",
    );

    expect(awsMock.clientConfigs).toEqual([]);
    expect(awsMock.send).not.toHaveBeenCalled();
  });
});

async function createAdapter(
  secretPatch: Partial<SecretPayload> = {},
  connectionPatch: Partial<ConnectionMetadata> = {},
  loadSecret?: (connection: ConnectionMetadata) => Promise<SecretPayload>,
  options?: S3AdapterOptions,
) {
  const { S3Adapter } = await import("./s3Adapter.js");
  const connection: ConnectionMetadata = {
    id: "conn" as ConnectionId,
    displayName: "Test",
    provider: "minio",
    endpoint: "http://127.0.0.1:9000",
    region: "us-east-1",
    addressing: "path",
    maskedAccessKeyId: "AKIA...TEST",
    skipTlsVerify: false,
    acceptedHttpWarning: true,
    pinnedBuckets: ["bucket"],
    bucketRegions: {},
    status: "verified",
    secretStorage: "plaintext",
    createdAt: "2026-06-06T00:00:00.000Z",
    updatedAt: "2026-06-06T00:00:00.000Z",
    ...connectionPatch,
  };
  const configStore = {
    findConnection: vi.fn(() => connection),
    patchConnection: vi.fn(),
  };
  const secretStore = {
    loadSecret: vi.fn(
      loadSecret ??
        (async () => ({
          accessKeyId: "AKIA_TEST",
          secretAccessKey: "secret",
          ...secretPatch,
        })),
    ),
  } as unknown as SecretStore;
  const logger = {
    addDiagnostic: vi.fn(),
    warn: vi.fn(),
  } as unknown as Logger;
  return Object.assign(
    new S3Adapter(configStore as unknown as ConfigStore, secretStore, logger, options),
    {
      configStoreMock: configStore,
      secretStoreMock: secretStore,
      loggerMock: logger,
    },
  );
}

async function waitForCondition(fn: () => boolean): Promise<void> {
  const started = Date.now();
  while (!fn()) {
    if (Date.now() - started > 1000) {
      throw new Error("Timed out waiting for condition.");
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

function setProxyEnvironment(patch: Record<string, string>): () => void {
  const keys = [
    "http_proxy",
    "HTTP_PROXY",
    "https_proxy",
    "HTTPS_PROXY",
    "no_proxy",
    "NO_PROXY",
    "all_proxy",
    "ALL_PROXY",
  ];
  const previous = new Map<string, string | undefined>();
  for (const key of keys) {
    previous.set(key, process.env[key]);
    delete process.env[key];
  }
  Object.assign(process.env, patch);
  return () => {
    for (const key of keys) {
      const value = previous.get(key);
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  };
}

function deferred(): { promise: Promise<void>; resolve(): void } {
  let resolve!: () => void;
  const promise = new Promise<void>((innerResolve) => {
    resolve = innerResolve;
  });
  return { promise, resolve };
}

function pngHeader(width: number, height: number): Buffer {
  const header = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(header, 0);
  header.writeUInt32BE(13, 8);
  header.write("IHDR", 12, "ascii");
  header.writeUInt32BE(width, 16);
  header.writeUInt32BE(height, 20);
  return header;
}

function gifHeader(width: number, height: number): Buffer {
  const header = Buffer.alloc(10);
  header.write("GIF89a", 0, "ascii");
  header.writeUInt16LE(width, 6);
  header.writeUInt16LE(height, 8);
  return header;
}

function jpegHeader(width: number, height: number): Buffer {
  return Buffer.from([
    0xff,
    0xd8,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    0x03,
    0x01,
    0x11,
    0x00,
    0x02,
    0x11,
    0x00,
    0x03,
    0x11,
    0x00,
  ]);
}

function jpegHeaderWithMetadataSegment(width: number, height: number): Buffer {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x42, 0x4b]),
    jpegHeader(width, height).subarray(2),
  ]);
}

function jpegHeaderWithRestartMarker(width: number, height: number): Buffer {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xd0]),
    jpegHeader(width, height).subarray(2),
  ]);
}

function jpegHeaderWithPaddingBytes(width: number, height: number): Buffer {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8, 0x42, 0x4b, 0x00]),
    jpegHeader(width, height).subarray(2),
  ]);
}

function jpegScanStartHeader(): Buffer {
  return Buffer.from([0xff, 0xd8, 0xff, 0xda, 0, 0, 0, 0, 0, 0, 0, 0]);
}

function truncatedJpegSegmentHeader(): Buffer {
  return Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
}

function malformedJpegSegmentHeader(): Buffer {
  return Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x01, 0, 0, 0, 0, 0, 0]);
}

function shortJpegStartOfFrameHeader(): Buffer {
  return Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x02]);
}

function webpHeader(width: number, height: number): Buffer {
  const header = Buffer.alloc(30);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(22, 4);
  header.write("WEBP", 8, "ascii");
  header.write("VP8X", 12, "ascii");
  header.writeUInt32LE(10, 16);
  writeUInt24LE(header, 24, width - 1);
  writeUInt24LE(header, 27, height - 1);
  return header;
}

function malformedWebpSignature(): Buffer {
  const header = Buffer.alloc(30);
  header.write("RIFX", 0, "ascii");
  header.write("WEBP", 8, "ascii");
  header.write("VP8X", 12, "ascii");
  return header;
}

function webpLossyHeader(width: number, height: number): Buffer {
  const header = Buffer.alloc(30);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(22, 4);
  header.write("WEBP", 8, "ascii");
  header.write("VP8 ", 12, "ascii");
  header.writeUInt32LE(10, 16);
  header.writeUInt16LE(width, 26);
  header.writeUInt16LE(height, 28);
  return header;
}

function webpLosslessHeader(width: number, height: number): Buffer {
  const header = Buffer.alloc(30);
  const encodedWidth = width - 1;
  const encodedHeight = height - 1;
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(22, 4);
  header.write("WEBP", 8, "ascii");
  header.write("VP8L", 12, "ascii");
  header.writeUInt32LE(5, 16);
  header[20] = 0x2f;
  header[21] = encodedWidth & 0xff;
  header[22] = ((encodedWidth >> 8) & 0x3f) | ((encodedHeight & 0x03) << 6);
  header[23] = (encodedHeight >> 2) & 0xff;
  header[24] = (encodedHeight >> 10) & 0xff;
  return header;
}

function writeUInt24LE(buffer: Buffer, offset: number, value: number): void {
  buffer[offset] = value & 0xff;
  buffer[offset + 1] = (value >> 8) & 0xff;
  buffer[offset + 2] = (value >> 16) & 0xff;
}

async function collectRecursive<T>(items: AsyncIterable<T>): Promise<T[]> {
  const collected: T[] = [];
  for await (const item of items) {
    collected.push(item);
  }
  return collected;
}

function mockPreviewObject(contentType: string | undefined, body: Buffer): void {
  awsMock.send
    .mockResolvedValueOnce({
      ContentLength: body.byteLength,
      ContentType: contentType,
      Metadata: {},
    })
    .mockResolvedValueOnce({})
    .mockResolvedValueOnce({
      Body: Readable.from([body]),
      ContentType: contentType,
    });
}

function hangingPreviewReadable(): Readable {
  return new Readable({
    read() {
      // Keep the stream open until the preview timeout destroys it.
    },
  });
}
