import type { ConnectionId, MetadataRewriteInput } from "../../shared/types.js";
import type { S3OperationOptions } from "./s3AdapterIdentityInputs.js";
import type { S3AdapterFacadeBoundary, S3AdapterRuntime } from "./s3AdapterRuntime.js";
import {
  bucketVersioningOperation,
  getTagsOperation,
  putTagsOperation,
  rewriteMetadataOperation,
} from "./s3ObjectMetadataOperations.js";

export function getTagsFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  connectionId: ConnectionId,
  bucket: string,
  key: string,
  options: S3OperationOptions,
): Promise<Record<string, string>> {
  return getTagsOperation(
    runtime.hosts.objectMetadataHost(facade),
    connectionId,
    bucket,
    key,
    options,
  );
}

export function putTagsFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  connectionId: ConnectionId,
  bucket: string,
  key: string,
  tags: Record<string, string>,
  options: S3OperationOptions,
): Promise<void> {
  return putTagsOperation(
    runtime.hosts.objectMetadataHost(facade),
    connectionId,
    bucket,
    key,
    tags,
    options,
  );
}

export function rewriteMetadataFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  input: MetadataRewriteInput & S3OperationOptions,
): Promise<void> {
  return rewriteMetadataOperation(runtime.hosts.objectMetadataHost(facade), input);
}

export function bucketVersioningFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  connectionId: ConnectionId,
  bucket: string,
  options: S3OperationOptions,
): Promise<string | undefined> {
  return bucketVersioningOperation(
    runtime.hosts.objectMetadataHost(facade),
    connectionId,
    bucket,
    options,
  );
}
