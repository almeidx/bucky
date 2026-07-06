import type { AdapterCopyInput } from "./s3AdapterInputs.js";
import type { S3AdapterFacadeBoundary, S3AdapterRuntime } from "./s3AdapterRuntime.js";
import { copyObjectOperation } from "./s3ObjectCopyOperations.js";

export function copyObjectFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  input: AdapterCopyInput,
): Promise<void> {
  return copyObjectOperation(runtime.hosts.objectCopyHost(facade), input);
}
