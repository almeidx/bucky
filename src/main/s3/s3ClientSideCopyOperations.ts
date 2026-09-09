import { GetObjectCommand, PutObjectCommand, type PutObjectCommandInput } from "@aws-sdk/client-s3";
import { copiedSourceIdentity } from "./s3MultipartCopySourceMetadata.js";
import { sdkStorageClass } from "./s3CopyEncoding.js";
import type {
  ClientSideCopyOptions,
  CopyObjectClients,
  CopyObjectIdentity,
  CopyObjectResult,
} from "./s3CopyOperationTypes.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";
import { providerNonNegativeNumber, providerStringRecord } from "./s3ProviderValues.js";

export async function clientSideCopyObject(
  clients: CopyObjectClients,
  input: CopyObjectIdentity,
  options: ClientSideCopyOptions,
): Promise<CopyObjectResult> {
  const source = await options.runSdk(() =>
    clients.sourceClient.send(
      new GetObjectCommand({ Bucket: input.sourceBucket, Key: input.sourceKey }),
      {
        abortSignal: options.abortSignal,
      },
    ),
  );
  if (!source.Body) {
    throw new Error("Provider did not return an object body for client-side copy.");
  }
  const preserveSourceHeaders = options.preserveSourceHeaders !== false;
  const putInput: PutObjectCommandInput = {
    Bucket: input.destinationBucket,
    Key: input.destinationKey,
    Body: source.Body,
    ContentLength: providerNonNegativeNumber(source.ContentLength),
    ContentType: preserveSourceHeaders
      ? (options.contentType ?? normalizeOptionalTrimmedString(source.ContentType))
      : options.contentType,
    ContentDisposition: preserveSourceHeaders
      ? (options.contentDisposition ?? normalizeOptionalTrimmedString(source.ContentDisposition))
      : options.contentDisposition,
    ContentEncoding: preserveSourceHeaders
      ? (options.contentEncoding ?? normalizeOptionalTrimmedString(source.ContentEncoding))
      : options.contentEncoding,
    CacheControl: preserveSourceHeaders
      ? (options.cacheControl ?? normalizeOptionalTrimmedString(source.CacheControl))
      : options.cacheControl,
    Metadata:
      options.metadata ?? (preserveSourceHeaders ? providerStringRecord(source.Metadata) : {}),
    StorageClass: preserveSourceHeaders
      ? (options.storageClass ??
        sdkStorageClass(normalizeOptionalTrimmedString(source.StorageClass)))
      : options.storageClass,
  };
  await options.runSdk(() =>
    clients.destinationClient.send(new PutObjectCommand(putInput), {
      abortSignal: options.abortSignal,
    }),
  );
  return { sourceIdentity: copiedSourceIdentity(source) };
}
