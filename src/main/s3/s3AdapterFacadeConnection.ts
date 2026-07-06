import type { ConnectionId, ConnectionMetadata, ValidationResult } from "../../shared/types.js";
import {
  rememberBucketRegionOperation,
  testConnectionOperation,
} from "./s3AdapterConnectionState.js";
import type { S3AdapterFacadeBoundary, S3AdapterRuntime } from "./s3AdapterRuntime.js";

export function testConnectionFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  connectionId: ConnectionId,
): Promise<ValidationResult> {
  return testConnectionOperation(runtime.hosts.connectionStateHost(facade), connectionId);
}

export function rememberBucketRegionFacade(
  runtime: S3AdapterRuntime,
  facade: S3AdapterFacadeBoundary,
  connectionId: ConnectionId,
  bucket: unknown,
  region: unknown,
): Promise<ConnectionMetadata> {
  return rememberBucketRegionOperation(
    runtime.hosts.connectionStateHost(facade),
    connectionId,
    bucket,
    region,
  );
}
