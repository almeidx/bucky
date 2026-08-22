import {
  normalizeUserMetadataRecord,
  validateMetadataRewrite,
} from "../../shared/modelMetadata.js";
import type { MetadataRewriteInput } from "../../shared/types.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";
import {
  type S3OperationOptions,
  normalizeAdapterObjectIdentity,
} from "./s3AdapterIdentityInputs.js";
import { clientSideCopyObject } from "./s3ClientSideCopyOperations.js";
import { copyObjectTaggingDirective, providerCapabilitiesFor } from "./s3CopyCapabilities.js";
import { encodeCopySource, sdkStorageClass } from "./s3CopyEncoding.js";
import { sendCopyObjectWithTaggingFallback } from "./s3CopyFallback.js";
import type { S3ObjectMetadataHost } from "./s3ObjectMetadataHost.js";

export async function rewriteMetadataOperation(
  host: S3ObjectMetadataHost,
  input: MetadataRewriteInput & S3OperationOptions,
): Promise<void> {
  const warnings = validateMetadataRewrite(input).filter(isBlockingMetadataRewriteWarning);
  if (warnings.length > 0) {
    throw new Error(warnings.join(" "));
  }
  const identity = normalizeAdapterObjectIdentity(input);
  const { client, connection } = await host.bundle(identity.connectionId, identity.bucket);
  const capabilities = providerCapabilitiesFor(connection);
  const metadata = normalizeUserMetadataRecord(input.userMetadata);
  const contentType = normalizeOptionalTrimmedString(input.contentType);
  const contentDisposition = normalizeOptionalTrimmedString(input.contentDisposition);
  const contentEncoding = normalizeOptionalTrimmedString(input.contentEncoding);
  const cacheControl = normalizeOptionalTrimmedString(input.cacheControl);
  const storageClass = sdkStorageClass(input.storageClass);
  const runSdk = <T>(fn: () => Promise<T>) => host.runSdk(identity.connectionId, fn);
  if (!capabilities.singleCopyObject) {
    await clientSideCopyObject(
      { sourceClient: client, destinationClient: client },
      {
        sourceBucket: identity.bucket,
        sourceKey: identity.key,
        destinationBucket: identity.bucket,
        destinationKey: identity.key,
      },
      {
        abortSignal: input.abortSignal,
        contentType,
        contentDisposition,
        contentEncoding,
        cacheControl,
        metadata,
        storageClass,
        runSdk,
      },
    );
    return;
  }
  await sendCopyObjectWithTaggingFallback({
    client,
    input: {
      Bucket: identity.bucket,
      Key: identity.key,
      CopySource: encodeCopySource(identity.bucket, identity.key),
      MetadataDirective: "REPLACE",
      ...copyObjectTaggingDirective(capabilities),
      ContentType: contentType,
      ContentDisposition: contentDisposition,
      ContentEncoding: contentEncoding,
      CacheControl: cacheControl,
      Metadata: metadata,
      StorageClass: storageClass,
    },
    abortSignal: input.abortSignal,
    runSdk,
    onUnsupportedTaggingDirective: capabilities.copyObjectTaggingFallback
      ? async () => {
          await clientSideCopyObject(
            { sourceClient: client, destinationClient: client },
            {
              sourceBucket: identity.bucket,
              sourceKey: identity.key,
              destinationBucket: identity.bucket,
              destinationKey: identity.key,
            },
            {
              abortSignal: input.abortSignal,
              contentType,
              contentDisposition,
              contentEncoding,
              cacheControl,
              metadata,
              storageClass,
              preserveSourceHeaders: false,
              runSdk,
            },
          );
        }
      : undefined,
  });
}

function isBlockingMetadataRewriteWarning(warning: string): boolean {
  return (
    warning === "User metadata must be an object." ||
    warning === "User metadata values must be strings." ||
    warning === "User metadata keys cannot be empty." ||
    warning === "User metadata keys are case-insensitive and must be unique." ||
    warning.startsWith("Metadata rewrite is unavailable for ")
  );
}
