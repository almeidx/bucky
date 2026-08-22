import { AbortMultipartUploadCommand, CreateMultipartUploadCommand } from "@aws-sdk/client-s3";
import { encodeTagging } from "./s3CopyEncoding.js";
import type {
  CopyObjectClients,
  CopyObjectIdentity,
  MultipartCopyOptions,
} from "./s3CopyOperationTypes.js";
import { copyMultipartUploadParts } from "./s3MultipartCopyParts.js";
import { loadMultipartCopySourceMetadata } from "./s3MultipartCopySourceMetadata.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";
import { providerString, providerStringRecord } from "./s3ProviderValues.js";

export async function multipartCopyObject(
  clients: CopyObjectClients,
  input: CopyObjectIdentity,
  size: number,
  options: MultipartCopyOptions,
): Promise<void> {
  const runSdk = options.runSdk;
  const shouldPreserveTags = options.capabilities.objectTagging;
  const { head, tags } = await loadMultipartCopySourceMetadata(clients, input, options);
  const created = await runSdk(() =>
    clients.destinationClient.send(
      new CreateMultipartUploadCommand({
        Bucket: input.destinationBucket,
        Key: input.destinationKey,
        ContentType: normalizeOptionalTrimmedString(head.ContentType),
        ContentDisposition: normalizeOptionalTrimmedString(head.ContentDisposition),
        ContentEncoding: normalizeOptionalTrimmedString(head.ContentEncoding),
        CacheControl: normalizeOptionalTrimmedString(head.CacheControl),
        Metadata: providerStringRecord(head.Metadata),
        ...(shouldPreserveTags ? { Tagging: encodeTagging(tags) } : {}),
      }),
      { abortSignal: options.abortSignal },
    ),
  );
  const uploadId = providerString(created.UploadId);
  if (!uploadId) {
    throw new Error("Provider did not return a multipart upload id.");
  }
  try {
    await copyMultipartUploadParts(clients, input, uploadId, size, options);
  } catch (error) {
    await runSdk(() =>
      clients.destinationClient.send(
        new AbortMultipartUploadCommand({
          Bucket: input.destinationBucket,
          Key: input.destinationKey,
          UploadId: uploadId,
        }),
      ),
    ).catch(() => undefined);
    throw error;
  }
}
