import { GetBucketVersioningCommand } from "@aws-sdk/client-s3";
import type { ConnectionId } from "../../shared/types.js";
import {
  type S3OperationOptions,
  normalizeAdapterBucketIdentity,
} from "./s3AdapterIdentityInputs.js";
import type { S3ObjectMetadataHost } from "./s3ObjectMetadataHost.js";
import { providerString } from "./s3ProviderValues.js";
export type { S3ObjectMetadataHost } from "./s3ObjectMetadataHost.js";
export { rewriteMetadataOperation } from "./s3ObjectMetadataRewriteOperations.js";
export { getTagsOperation, putTagsOperation } from "./s3ObjectTaggingOperations.js";

export async function bucketVersioningOperation(
  host: S3ObjectMetadataHost,
  connectionId: ConnectionId,
  bucket: string,
  options: S3OperationOptions = {},
): Promise<string | undefined> {
  const identity = normalizeAdapterBucketIdentity({ connectionId, bucket });
  const { client } = await host.bundle(identity.connectionId, identity.bucket);
  const response = await host.runSdk(identity.connectionId, () =>
    client.send(new GetBucketVersioningCommand({ Bucket: identity.bucket }), {
      abortSignal: options.abortSignal,
    }),
  );
  return providerString(response.Status);
}
