import { ListObjectsV2Command } from "@aws-sdk/client-s3";
import { MAX_LIST_KEYS } from "../../shared/constants.js";
import type { ConnectionId } from "../../shared/types.js";
import type { S3OperationOptions } from "./s3AdapterIdentityInputs.js";
import { normalizeAdapterRecursiveListInput } from "./s3AdapterRequestInputs.js";
import type { RecursiveObjectSummary, S3ObjectDataHost } from "./s3ObjectDataOperationTypes.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";
import {
  dateToIsoString,
  providerContinuationToken,
  providerNonNegativeNumber,
  providerString,
} from "./s3ProviderValues.js";

export async function* listObjectsRecursiveOperation(
  host: S3ObjectDataHost,
  connectionId: ConnectionId,
  bucket: string,
  prefix: string,
  options: S3OperationOptions = {},
): AsyncGenerator<RecursiveObjectSummary> {
  const normalized = normalizeAdapterRecursiveListInput({ connectionId, bucket, prefix });
  if (options.abortSignal?.aborted) {
    return;
  }
  const { client } = await host.bundle(normalized.connectionId, normalized.bucket);
  let continuationToken: string | undefined;
  do {
    if (options.abortSignal?.aborted) {
      return;
    }
    const response = await host.runSdk(normalized.connectionId, () =>
      client.send(
        new ListObjectsV2Command({
          Bucket: normalized.bucket,
          Prefix: normalized.prefix,
          MaxKeys: MAX_LIST_KEYS,
          ContinuationToken: continuationToken,
        }),
        { abortSignal: options.abortSignal },
      ),
    );
    for (const object of response.Contents ?? []) {
      if (options.abortSignal?.aborted) {
        return;
      }
      const key = providerString(object.Key);
      if (key) {
        yield {
          key,
          size: providerNonNegativeNumber(object.Size),
          etag: normalizeOptionalTrimmedString(object.ETag),
          lastModified: dateToIsoString(object.LastModified),
        };
      }
    }
    continuationToken = providerContinuationToken(response.NextContinuationToken);
  } while (continuationToken);
}
