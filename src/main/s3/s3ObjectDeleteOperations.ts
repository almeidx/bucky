import { DeleteObjectCommand, DeleteObjectsCommand } from "@aws-sdk/client-s3";
import type { ConnectionId, DeleteObjectOutcome } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import type { S3OperationOptions } from "./s3AdapterIdentityInputs.js";
import { normalizeAdapterDeleteInput } from "./s3AdapterMutationInputs.js";
import type { S3ObjectDataHost } from "./s3ObjectDataOperationTypes.js";
import { copiedSourceIdentity } from "./s3MultipartCopySourceMetadata.js";
import type { CopiedSourceIdentity } from "./s3CopyOperationTypes.js";
import { providerCapabilitiesForClient } from "./s3CopyCapabilities.js";
import { normalizeAdapterObjectIdentity } from "./s3AdapterIdentityInputs.js";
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

// Move cleanup is separate from explicit user deletion. Never retry this request
// without its condition or delete a specific version (which would expose history).
export async function deleteCopiedSourceOperation(
  host: S3ObjectDataHost,
  connectionId: ConnectionId,
  bucket: string,
  key: string,
  sourceIdentity: CopiedSourceIdentity,
  options: S3OperationOptions = {},
): Promise<DeleteObjectOutcome> {
  const normalized = normalizeAdapterObjectIdentity({ connectionId, bucket, key });
  try {
    const identity =
      sourceIdentity &&
      copiedSourceIdentity({
        ETag: sourceIdentity.etag,
        ContentLength: sourceIdentity.size,
        VersionId: sourceIdentity.versionId,
      });
    if (!identity) {
      throw new Error("The copy did not identify its source; original was retained.");
    }
    // IfMatch only compares ETags: identical-content overwrites and metadata-only
    // changes can still match. It cannot pin a revision, so retain versioned sources
    // rather than risk hiding a newer revision with a current-key delete. Even a null
    // version may belong to a suspended versioned bucket, so retain those sources too.
    if (sourceIdentity.versionId !== undefined) {
      throw new Error("Safe removal of a versioned source is unavailable; original was retained.");
    }
    const { client, connection } = await host.bundle(normalized.connectionId, normalized.bucket);
    if (!(await providerCapabilitiesForClient(connection, client)).conditionalSourceDelete) {
      throw new Error(
        "This provider does not have verified conditional delete support; original was retained.",
      );
    }
    await host.runSdk(normalized.connectionId, () =>
      client.send(
        new DeleteObjectCommand({
          Bucket: normalized.bucket,
          Key: normalized.key,
          IfMatch: identity.etag,
        }),
        { abortSignal: options.abortSignal },
      ),
    );
    return { key: normalized.key, status: "succeeded", message: "Deleted the copied source." };
  } catch (cause) {
    const error = normalizeError(cause, "delete copied source");
    return {
      key: normalized.key,
      status: "failed",
      message:
        error.category === "precondition-failed"
          ? `The source changed after copy; original was retained: ${error.message}`
          : `Original deletion could not be confirmed: ${error.message}`,
      error,
    };
  }
}
