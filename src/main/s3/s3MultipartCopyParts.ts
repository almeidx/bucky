import { CompleteMultipartUploadCommand, UploadPartCopyCommand } from "@aws-sdk/client-s3";
import { SINGLE_COPY_LIMIT_BYTES } from "../../shared/constants.js";
import { encodeCopySource } from "./s3CopyEncoding.js";
import type {
  CopiedSourceIdentity,
  CopyObjectClients,
  CopyObjectIdentity,
  MultipartCopyOptions,
} from "./s3CopyOperationTypes.js";
import { providerString } from "./s3ProviderValues.js";

export async function copyMultipartUploadParts(
  clients: CopyObjectClients,
  input: CopyObjectIdentity,
  uploadId: string,
  identity: CopiedSourceIdentity,
  options: MultipartCopyOptions,
): Promise<void> {
  const runSdk = options.runSdk;
  const { size, etag: sourceEtag, versionId } = identity;
  const source = encodeCopySource(input.sourceBucket, input.sourceKey, versionId);
  const partSize = multipartCopyPartSize(size);
  const parts: Array<{ ETag: string; PartNumber: number }> = [];
  for (let start = 0, partNumber = 1; start < size; start += partSize, partNumber += 1) {
    const end = Math.min(size - 1, start + partSize - 1);
    const copied = await runSdk(() =>
      clients.destinationClient.send(
        new UploadPartCopyCommand({
          Bucket: input.destinationBucket,
          Key: input.destinationKey,
          UploadId: uploadId,
          PartNumber: partNumber,
          CopySource: source,
          CopySourceIfMatch: sourceEtag,
          CopySourceRange: `bytes=${start}-${end}`,
        }),
        { abortSignal: options.abortSignal },
      ),
    );
    const etag = providerString(copied.CopyPartResult?.ETag);
    if (!etag) {
      throw new Error(`Provider did not return an ETag for copied part ${partNumber}.`);
    }
    parts.push({ ETag: etag, PartNumber: partNumber });
  }
  await runSdk(() =>
    clients.destinationClient.send(
      new CompleteMultipartUploadCommand({
        Bucket: input.destinationBucket,
        Key: input.destinationKey,
        UploadId: uploadId,
        MultipartUpload: { Parts: parts },
      }),
      { abortSignal: options.abortSignal },
    ),
  );
}

function multipartCopyPartSize(size: number): number {
  return Math.max(SINGLE_COPY_LIMIT_BYTES, Math.ceil(size / 10_000));
}
