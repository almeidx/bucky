import type { CreateObjectRequest, ObjectRow } from "../../shared/types.js";
import type { AdapterCopyInput } from "./s3AdapterInputs.js";
import type { S3AdapterFacadeBoundary, S3AdapterRuntime } from "./s3AdapterRuntime.js";
import { copyObjectOperation } from "./s3ObjectCopyOperations.js";
import { createObjectOperation } from "./s3CreateObjectOperations.js";

export function copyObjectFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  input: AdapterCopyInput,
): Promise<void> {
  return copyObjectOperation(runtime.hosts.objectCopyHost(facade), input);
}

export function createObjectFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  input: CreateObjectRequest,
): Promise<ObjectRow> {
  return createObjectOperation(runtime.hosts.objectDataHost(facade), input);
}
