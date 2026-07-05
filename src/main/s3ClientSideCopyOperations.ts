import { GetObjectCommand, PutObjectCommand, type PutObjectCommandInput } from "@aws-sdk/client-s3";
import { sdkStorageClass } from "./s3CopyEncoding.js";
import type {
  ClientSideCopyOptions,
  CopyObjectClients,
  CopyObjectIdentity,
} from "./s3CopyOperationTypes.js";
import {
  normalizeOptionalProviderString,
  providerNonNegativeNumber,
  providerStringRecord,
} from "./s3ProviderValues.js";

export async function clientSideCopyObject(
  clients: CopyObjectClients,
  input: CopyObjectIdentity,
  options: ClientSideCopyOptions,
): Promise<void> {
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
      ? (options.contentType ?? normalizeOptionalProviderString(source.ContentType))
      : options.contentType,
    ContentDisposition: preserveSourceHeaders
      ? (options.contentDisposition ?? normalizeOptionalProviderString(source.ContentDisposition))
      : options.contentDisposition,
    ContentEncoding: preserveSourceHeaders
      ? (options.contentEncoding ?? normalizeOptionalProviderString(source.ContentEncoding))
      : options.contentEncoding,
    CacheControl: preserveSourceHeaders
      ? (options.cacheControl ?? normalizeOptionalProviderString(source.CacheControl))
      : options.cacheControl,
    Metadata:
      options.metadata ?? (preserveSourceHeaders ? providerStringRecord(source.Metadata) : {}),
    StorageClass: preserveSourceHeaders
      ? (options.storageClass ??
        sdkStorageClass(normalizeOptionalProviderString(source.StorageClass)))
      : options.storageClass,
  };
  await options.runSdk(() =>
    clients.destinationClient.send(new PutObjectCommand(putInput), {
      abortSignal: options.abortSignal,
    }),
  );
}
