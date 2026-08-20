import type { ConnectionId, DeleteObjectOutcome } from "../../shared/types.js";
import type { S3OperationOptions } from "./s3AdapterIdentityInputs.js";
import type { AdapterPutObjectInput } from "./s3AdapterMutationInputs.js";
import type { S3AdapterFacadeBoundary, S3AdapterRuntime } from "./s3AdapterRuntime.js";
import {
  deleteObjectsOperation,
  listObjectsRecursiveOperation,
  putObjectOperation,
  type RecursiveObjectSummary,
} from "./s3ObjectDataOperations.js";

export function deleteObjectsFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  connectionId: ConnectionId,
  bucket: string,
  keys: string[],
  options: S3OperationOptions,
): Promise<DeleteObjectOutcome[]> {
  return deleteObjectsOperation(
    runtime.hosts.objectDataHost(facade),
    connectionId,
    bucket,
    keys,
    options,
  );
}

export async function* listObjectsRecursiveFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  connectionId: ConnectionId,
  bucket: string,
  prefix: string,
  options: S3OperationOptions,
): AsyncGenerator<RecursiveObjectSummary> {
  yield* listObjectsRecursiveOperation(
    runtime.hosts.objectDataHost(facade),
    connectionId,
    bucket,
    prefix,
    options,
  );
}

export function putObjectFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  input: AdapterPutObjectInput,
): Promise<void> {
  return putObjectOperation(runtime.hosts.objectDataHost(facade), input);
}
