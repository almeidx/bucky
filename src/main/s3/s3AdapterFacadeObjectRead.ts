import type {
  ConnectionId,
  DirectJumpResult,
  HeadObjectDetails,
  PresignRequest,
  PresignResult,
  PreviewRequest,
  PreviewResult,
} from "../../shared/types.js";
import type { S3OperationOptions } from "./s3AdapterIdentityInputs.js";
import type { S3AdapterFacadeBoundary, S3AdapterRuntime } from "./s3AdapterRuntime.js";
import { directJumpOperation } from "./s3DirectJumpOperations.js";
import { headObjectOperation } from "./s3HeadObjectOperations.js";
import { presignOperation } from "./s3PresignOperations.js";
import { previewOperation } from "./s3PreviewOperations.js";

export function headObjectFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  connectionId: ConnectionId,
  bucket: string,
  key: string,
  includeTags: boolean,
  options: S3OperationOptions,
): Promise<HeadObjectDetails> {
  return headObjectOperation(
    runtime.hosts.headObjectHost(facade),
    connectionId,
    bucket,
    key,
    includeTags,
    options,
  );
}

export function directJumpFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  connectionId: ConnectionId,
  bucket: string,
  input: string,
): Promise<DirectJumpResult> {
  return directJumpOperation(runtime.hosts.directJumpHost(facade), connectionId, bucket, input);
}

export function previewFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  request: PreviewRequest,
  options: S3OperationOptions,
): Promise<PreviewResult> {
  return previewOperation(runtime.hosts.previewOperationsHost(facade), request, options);
}

export function presignFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  request: PresignRequest,
): Promise<PresignResult> {
  return presignOperation(runtime.hosts.presignHost(facade), request);
}
