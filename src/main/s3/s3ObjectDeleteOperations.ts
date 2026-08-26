import { DeleteObjectsCommand } from "@aws-sdk/client-s3";
import type { ConnectionId, DeleteObjectOutcome } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import type { S3OperationOptions } from "./s3AdapterIdentityInputs.js";
import { normalizeAdapterDeleteInput } from "./s3AdapterMutationInputs.js";
import type { S3ObjectDataHost } from "./s3ObjectDataOperationTypes.js";
import { providerString } from "./s3ProviderValues.js";

export async function deleteObjectsOperation(
  host: S3ObjectDataHost,
  connectionId: ConnectionId,
  bucket: string,
  keys: string[],
  options: S3OperationOptions = {},
): Promise<DeleteObjectOutcome[]> {
  const normalized = normalizeAdapterDeleteInput({ connectionId, bucket, keys });
  const { client } = await host.bundle(normalized.connectionId, normalized.bucket);
  const outcomes: DeleteObjectOutcome[] = [];
  for (let index = 0; index < normalized.keys.length; index += 1000) {
    const batch = normalized.keys.slice(index, index + 1000);
    const response = await host.runSdk(normalized.connectionId, () =>
      client.send(
        new DeleteObjectsCommand({
          Bucket: normalized.bucket,
          Delete: {
            Objects: batch.map((Key) => ({ Key })),
            Quiet: false,
          },
        }),
        { abortSignal: options.abortSignal },
      ),
    );
    const failures = new Map(
      (response.Errors ?? []).flatMap((error) => {
        const key = providerString(error.Key);
        if (!key) {
          return [];
        }
        return [
          [
            key,
            normalizeError(
              {
                name: providerString(error.Code) ?? "DeleteObjectFailed",
                message: providerString(error.Message) ?? `Delete failed for ${key}.`,
              },
              "delete",
            ),
          ],
        ];
      }),
    );
    for (const key of batch) {
      const error = failures.get(key);
      outcomes.push(
        error
          ? {
              key,
              status: "failed",
              message: error.message,
              error,
            }
          : {
              key,
              status: "succeeded",
              message: "Delete request completed.",
            },
      );
    }
  }
  return outcomes;
}
