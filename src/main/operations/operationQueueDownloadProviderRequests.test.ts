import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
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
      ContentLength: 12,
      ETag: ' "etag" ',
    });

    expect(result).toEqual({
      checksum: { crc32: "crc32" },
      contentLength: 12,
      etag: '"etag"',
      resumeIdentity: {
        contentLength: 12,
        etag: '"etag"',
      },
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
