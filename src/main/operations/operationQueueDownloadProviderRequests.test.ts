import { GetObjectCommand, HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { NodeHttpHandler } from "@smithy/node-http-handler";
import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import type { ConnectionId, DownloadRequest } from "../../shared/types.js";
import {
  buildDownloadGetCommand,
  buildDownloadHeadCommand,
  normalizeDownloadObjectHead,
} from "./operationQueueDownloadProviderRequests.js";

const connectionId = "conn" as ConnectionId;

describe("operationQueueDownloadProviderRequests", () => {
  it("builds head commands and normalizes resume identity", () => {
    const command = buildDownloadHeadCommand(makeRequest(), "folder/file.txt");

    expect(command).toBeInstanceOf(HeadObjectCommand);
    expect(command).toMatchObject({
      input: {
        Bucket: "bucket",
        ChecksumMode: "ENABLED",
        Key: "folder/file.txt",
      },
    });

    const result = normalizeDownloadObjectHead({
      ChecksumCRC32: " crc32 ",
      ChecksumCRC32C: " crc32c ",
      ChecksumCRC64NVME: " crc64nvme ",
      ChecksumSHA1: " sha1 ",
      ChecksumSHA256: " sha256 ",
      ChecksumSHA512: " sha512 ",
      ChecksumMD5: " md5 ",
      ChecksumXXHASH64: " xxhash64 ",
      ChecksumXXHASH3: " xxhash3 ",
      ChecksumXXHASH128: " xxhash128 ",
      ChecksumType: " FULL_OBJECT ",
      ContentLength: 12,
      ETag: ' "etag" ',
    });

    expect(result).toEqual({
      checksum: {
        crc32: "crc32",
        crc32c: "crc32c",
        crc64nvme: "crc64nvme",
        sha1: "sha1",
        sha256: "sha256",
        sha512: "sha512",
        md5: "md5",
        xxhash64: "xxhash64",
        xxhash3: "xxhash3",
        xxhash128: "xxhash128",
      },
      checksumType: "FULL_OBJECT",
      contentLength: 12,
      etag: '"etag"',
      resumeIdentity: {
        contentLength: 12,
        etag: '"etag"',
      },
    });
  });

  it.each(["FULL_OBJECT", "COMPOSITE", "UNKNOWN_PROVIDER_TYPE"])(
    "preserves checksum type %s without inferring a different type",
    (checksumType) => {
      expect(normalizeDownloadObjectHead({ ChecksumType: ` ${checksumType} ` }).checksumType).toBe(
        checksumType,
      );
    },
  );

  it.each([undefined, "", " \t "])("normalizes missing checksum type %j", (checksumType) => {
    expect(
      normalizeDownloadObjectHead({
        ChecksumSHA256: " ",
        ChecksumType: checksumType,
      }),
    ).toEqual({
      checksum: undefined,
      checksumType: undefined,
      contentLength: undefined,
      etag: undefined,
      resumeIdentity: {},
    });
  });

  it("builds resumed object body commands with range and etag precondition", () => {
    const command = buildDownloadGetCommand(makeRequest(), "folder/file.txt", 5, '"etag"');

    expect(command).toBeInstanceOf(GetObjectCommand);
    expect(command).toMatchObject({
      input: {
        Bucket: "bucket",
        IfMatch: '"etag"',
        Key: "folder/file.txt",
        Range: "bytes=5-",
      },
    });
  });

  const payload = Buffer.from("hello world");
  const compositeSha256 = createHash("sha256")
    .update(createHash("sha256").update(payload.subarray(0, 5)).digest())
    .update(createHash("sha256").update(payload.subarray(5)).digest())
    .digest("base64");

  const checksumResponses: {
    name: string;
    bytesDone: number;
    headers: Record<string, string>;
  }[] = [
    {
      name: "canonical composite checksum",
      bytesDone: 0,
      headers: {
        "x-amz-checksum-type": "COMPOSITE",
        "x-amz-checksum-sha256": `${compositeSha256}-2`,
      },
    },
    {
      name: "composite checksum without a part-count suffix",
      bytesDone: 0,
      headers: {
        "x-amz-checksum-type": "COMPOSITE",
        "x-amz-checksum-sha256": compositeSha256,
      },
    },
    {
      name: "unsupported full-object checksum",
      bytesDone: 0,
      headers: {
        "x-amz-checksum-type": "FULL_OBJECT",
        "x-amz-checksum-sha512": createHash("sha512").update(payload).digest("base64"),
      },
    },
    {
      name: "range response carrying a whole-object checksum",
      bytesDone: 5,
      headers: {
        "x-amz-checksum-type": "FULL_OBJECT",
        "x-amz-checksum-sha256": createHash("sha256").update(payload).digest("base64"),
      },
    },
  ];

  it.each(checksumResponses)(
    "leaves $name verification to the completed file",
    async ({ bytesDone, headers }) => {
      const requests: { method: string; headers: Record<string, string> }[] = [];
      const body = payload.subarray(bytesDone);
      const client = new S3Client({
        region: "us-east-1",
        credentials: { accessKeyId: "fixture", secretAccessKey: "fixture" },
        responseChecksumValidation: "WHEN_SUPPORTED",
        requestHandler: {
          handle: async (request: Parameters<NodeHttpHandler["handle"]>[0]) => {
            requests.push({ method: request.method, headers: request.headers });
            const isHead = request.method === "HEAD";
            return {
              response: {
                statusCode: !isHead && bytesDone > 0 ? 206 : 200,
                headers: isHead
                  ? { "content-length": String(payload.length) }
                  : { "content-length": String(body.length), ...headers },
                body: Readable.from(isHead ? [] : [body]),
              },
            };
          },
        },
      });

      try {
        const response = await client.send(
          buildDownloadGetCommand(makeRequest(), "folder/file.txt", bytesDone, '"etag"'),
        );
        await expect(response.Body?.transformToString()).resolves.toBe(body.toString());
        expect(requests[0]?.headers["x-amz-checksum-mode"]).toBeUndefined();
        expect(requests[0]?.headers.range).toBe(bytesDone > 0 ? `bytes=${bytesDone}-` : undefined);
        expect(requests[0]?.headers["if-match"]).toBe(bytesDone > 0 ? '"etag"' : undefined);

        await client.send(buildDownloadHeadCommand(makeRequest(), "folder/file.txt"));
        expect(requests[1]?.headers["x-amz-checksum-mode"]).toBe("ENABLED");
      } finally {
        client.destroy();
      }
    },
  );
});

function makeRequest(): DownloadRequest {
  return {
    bucket: "bucket",
    conflictPolicy: "overwrite",
    connectionId,
    destination: "/tmp/download",
    destinationKind: "directory",
    keys: ["folder/file.txt"],
    prefixes: [],
  };
}
