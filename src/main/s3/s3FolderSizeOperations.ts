import type { ConnectionId, FolderSizeInput, FolderSizeResult } from "../../shared/types.js";
import { normalizeAdapterRecursiveListInput, type S3OperationOptions } from "./s3AdapterInputs.js";
import type { RecursiveObjectSummary } from "./s3ObjectDataOperationTypes.js";

export interface FolderSizeHost {
  listObjectsRecursive(
    connectionId: ConnectionId,
    bucket: string,
    prefix: string,
    options?: S3OperationOptions,
  ): AsyncGenerator<RecursiveObjectSummary>;
}

export async function calculateFolderSizeOperation(
  host: FolderSizeHost,
  input: FolderSizeInput,
  options: S3OperationOptions = {},
): Promise<FolderSizeResult> {
  const normalized = normalizeAdapterRecursiveListInput(input);
  let objectCount = 0;
  let totalBytes = 0;

  for await (const object of host.listObjectsRecursive(
    normalized.connectionId as ConnectionId,
    normalized.bucket,
    normalized.prefix,
    options,
  )) {
    if (options.abortSignal?.aborted) {
      break;
    }
    objectCount += 1;
    totalBytes += object.size ?? 0;
  }

  return {
    bucket: normalized.bucket,
    prefix: normalized.prefix,
    objectCount,
    totalBytes,
  };
}
