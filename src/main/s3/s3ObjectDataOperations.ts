import { PutObjectCommand } from "@aws-sdk/client-s3";
import {
  type AdapterPutObjectInput,
  normalizeAdapterPutObjectInput,
} from "./s3AdapterMutationInputs.js";
import type { S3ObjectDataHost } from "./s3ObjectDataOperationTypes.js";
export { deleteObjectsOperation } from "./s3ObjectDeleteOperations.js";
export { listObjectsRecursiveOperation } from "./s3ObjectListingOperations.js";
export type { RecursiveObjectSummary, S3ObjectDataHost } from "./s3ObjectDataOperationTypes.js";

export async function putObjectOperation(
  host: S3ObjectDataHost,
  input: AdapterPutObjectInput,
): Promise<void> {
  const normalized = normalizeAdapterPutObjectInput(input);
  const { client } = await host.bundle(normalized.connectionId, normalized.bucket);
  await host.runSdk(normalized.connectionId, () =>
    client.send(
      new PutObjectCommand({
        Bucket: normalized.bucket,
        Key: normalized.key,
        Body: normalized.body,
        ContentLength: normalized.size,
      }),
      { abortSignal: normalized.abortSignal },
    ),
  );
}
