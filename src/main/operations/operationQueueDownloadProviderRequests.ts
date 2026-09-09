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
  checksumType?: string;
  contentLength?: number;
  etag?: string;
  resumeIdentity: DownloadResumeIdentity;
}

type DownloadObjectHeadOutput = Pick<
  HeadObjectCommandOutput,
  | "ChecksumCRC32"
  | "ChecksumCRC32C"
  | "ChecksumCRC64NVME"
  | "ChecksumSHA1"
  | "ChecksumSHA256"
  | "ChecksumSHA512"
  | "ChecksumMD5"
  | "ChecksumXXHASH64"
  | "ChecksumXXHASH3"
  | "ChecksumXXHASH128"
  | "ContentLength"
  | "ETag"
> & { ChecksumType?: string };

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
      crc64nvme: head.ChecksumCRC64NVME,
      sha1: head.ChecksumSHA1,
      sha256: head.ChecksumSHA256,
      sha512: head.ChecksumSHA512,
      md5: head.ChecksumMD5,
      xxhash64: head.ChecksumXXHASH64,
      xxhash3: head.ChecksumXXHASH3,
      xxhash128: head.ChecksumXXHASH128,
    }),
    checksumType: normalizeOptionalTrimmedString(head.ChecksumType),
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
  const command = new GetObjectCommand({
    Bucket: request.bucket,
    Key: key,
    Range: bytesDone > 0 ? `bytes=${bytesDone}-` : undefined,
    IfMatch: bytesDone > 0 ? etag : undefined,
  });
  // Verify the completed staging file against HEAD metadata. The SDK otherwise
  // infers checksum validation for GET, including ranges and unsupported values.
  command.middlewareStack.addRelativeTo(
    (next: ReturnType<GetObjectCommand["resolveMiddleware"]>) =>
      async (args: Parameters<typeof next>[0]) => {
        delete args.input.ChecksumMode;
        return next(args);
      },
    {
      name: "downloadWholeObjectChecksumPolicy",
      relation: "after",
      toMiddleware: "flexibleChecksumsInputMiddleware",
    },
  );
  return command;
}
