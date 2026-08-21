import {
  GetObjectCommand,
  HeadObjectCommand,
  type HeadObjectCommandOutput,
} from "@aws-sdk/client-s3";
import type { DownloadRequest } from "../../shared/types.js";
import { definedDownloadChecksum } from "./operationQueueDownloadIntegrity.js";
import type { DownloadResumeIdentity } from "./operationQueueDownloadPartFiles.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";
import { providerNonNegativeNumber } from "../s3/s3ProviderValues.js";

export interface DownloadObjectHead {
  checksum?: Record<string, string>;
  contentLength?: number;
  etag?: string;
  resumeIdentity: DownloadResumeIdentity;
}

type DownloadObjectHeadOutput = Pick<
  HeadObjectCommandOutput,
  "ChecksumCRC32" | "ChecksumCRC32C" | "ChecksumSHA1" | "ChecksumSHA256" | "ContentLength" | "ETag"
>;

export function buildDownloadHeadCommand(request: DownloadRequest, key: string): HeadObjectCommand {
  return new HeadObjectCommand({
    Bucket: request.bucket,
    Key: key,
    ChecksumMode: "ENABLED",
  });
}

export function normalizeDownloadObjectHead(head: DownloadObjectHeadOutput): DownloadObjectHead {
  const contentLength = providerNonNegativeNumber(head.ContentLength);
  const etag = normalizeOptionalTrimmedString(head.ETag);
  const resumeIdentity: DownloadResumeIdentity = {
    ...(etag ? { etag } : {}),
    ...(contentLength === undefined ? {} : { contentLength }),
  };
  return {
    checksum: definedDownloadChecksum({
      crc32: head.ChecksumCRC32,
      crc32c: head.ChecksumCRC32C,
      sha1: head.ChecksumSHA1,
      sha256: head.ChecksumSHA256,
    }),
    contentLength,
    etag,
    resumeIdentity,
  };
}

export function buildDownloadGetCommand(
  request: DownloadRequest,
  key: string,
  bytesDone: number,
  etag: string | undefined,
): GetObjectCommand {
  return new GetObjectCommand({
    Bucket: request.bucket,
    Key: key,
    Range: bytesDone > 0 ? `bytes=${bytesDone}-` : undefined,
    IfMatch: bytesDone > 0 ? etag : undefined,
  });
}
