import { HeadObjectCommand } from "@aws-sdk/client-s3";
import { isBucketVersioningVisible } from "../../shared/modelIntegrity.js";
import { objectDetailsToInspector } from "../../shared/modelObjectRows.js";
import type { ConnectionId, HeadObjectDetails } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";
import {
  type S3OperationOptions,
  normalizeAdapterObjectIdentity,
} from "./s3AdapterIdentityInputs.js";
import type { S3ClientBundle } from "./s3ClientFactory.js";
import {
  dateToIsoString,
  definedChecksum,
  providerNonNegativeNumber,
  providerStringRecord,
} from "./s3ProviderValues.js";

export interface S3HeadObjectHost {
  bundle(connectionId: ConnectionId, bucket?: string): Promise<S3ClientBundle>;
  runSdk<T>(connectionId: ConnectionId, fn: () => Promise<T>): Promise<T>;
  bucketVersioning(
    connectionId: ConnectionId,
    bucket: string,
    options?: S3OperationOptions,
  ): Promise<string | undefined>;
  getTags(
    connectionId: ConnectionId,
    bucket: string,
    key: string,
    options?: S3OperationOptions,
  ): Promise<Record<string, string>>;
}

export async function headObjectOperation(
  host: S3HeadObjectHost,
  connectionId: ConnectionId,
  bucket: string,
  key: string,
  includeTags = false,
  options: S3OperationOptions = {},
): Promise<HeadObjectDetails> {
  const identity = normalizeAdapterObjectIdentity({ connectionId, bucket, key });
  const { client, connection } = await host.bundle(identity.connectionId, identity.bucket);
  const effectiveRegion = connection.bucketRegions[identity.bucket] ?? connection.region;
  try {
    const [head, versioning] = await Promise.all([
      host.runSdk(identity.connectionId, () =>
        client.send(
          new HeadObjectCommand({
            Bucket: identity.bucket,
            Key: identity.key,
            ChecksumMode: "ENABLED",
          }),
          {
            abortSignal: options.abortSignal,
          },
        ),
      ),
      host.bucketVersioning(identity.connectionId, identity.bucket, options).catch(() => undefined),
    ]);
    const tags = includeTags
      ? await host
          .getTags(identity.connectionId, identity.bucket, identity.key, options)
          .catch(() => undefined)
      : undefined;
    return objectDetailsToInspector({
      bucket: identity.bucket,
      key: identity.key,
      size: providerNonNegativeNumber(head.ContentLength),
      lastModified: dateToIsoString(head.LastModified),
      etag: normalizeOptionalTrimmedString(head.ETag),
      checksum: definedChecksum({
        crc32: head.ChecksumCRC32,
        crc32c: head.ChecksumCRC32C,
        sha1: head.ChecksumSHA1,
        sha256: head.ChecksumSHA256,
      }),
      storageClass: normalizeOptionalTrimmedString(head.StorageClass),
      contentType: normalizeOptionalTrimmedString(head.ContentType),
      contentDisposition: normalizeOptionalTrimmedString(head.ContentDisposition),
      contentEncoding: normalizeOptionalTrimmedString(head.ContentEncoding),
      cacheControl: normalizeOptionalTrimmedString(head.CacheControl),
      metadata: providerStringRecord(head.Metadata),
      tags,
      versioningWarning: isBucketVersioningVisible(versioning)
        ? "This bucket is versioned. Deletes create delete markers and metadata rewrites create new versions."
        : undefined,
      detectedRegion: effectiveRegion,
    });
  } catch (error) {
    throw normalizeError(error, "head object");
  }
}
