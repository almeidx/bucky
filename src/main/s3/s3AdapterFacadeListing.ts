import type {
  BucketSummary,
  ConnectionId,
  ListPrefixInput,
  ListPrefixResult,
} from "../../shared/types.js";
import type { S3OperationOptions } from "./s3AdapterIdentityInputs.js";
import type { S3AdapterFacadeBoundary, S3AdapterRuntime } from "./s3AdapterRuntime.js";
import { deleteBucketOperation, headBucketOperation } from "./s3BucketOperations.js";
import { listBucketsOperation } from "./s3BucketDiscoveryOperations.js";
import { listPrefixOperation } from "./s3PrefixListingOperations.js";

export function listBucketsFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  connectionId: ConnectionId,
): Promise<BucketSummary[]> {
  return listBucketsOperation(runtime.hosts.bucketOperationsHost(facade), connectionId);
}

export function headBucketFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  connectionId: ConnectionId,
  bucket: string,
): Promise<void> {
  return headBucketOperation(runtime.hosts.bucketOperationsHost(facade), connectionId, bucket);
}

export function deleteBucketFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  connectionId: ConnectionId,
  bucket: string,
): Promise<void> {
  return deleteBucketOperation(runtime.hosts.bucketOperationsHost(facade), connectionId, bucket);
}

export function listPrefixFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  input: ListPrefixInput,
  options: S3OperationOptions,
): Promise<ListPrefixResult> {
  return listPrefixOperation(runtime.hosts.prefixListingHost(facade), input, options);
}
