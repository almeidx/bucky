import type { ConnectionId } from "../../shared/types.js";
import {
  normalizeAdapterObjectKey,
  normalizeAdapterRequiredString,
} from "./s3AdapterInputPrimitives.js";

export interface S3OperationOptions {
  abortSignal?: AbortSignal;
}

export interface AdapterObjectIdentity {
  connectionId: ConnectionId;
  bucket: string;
  key: string;
}

export interface AdapterBucketIdentity {
  connectionId: ConnectionId;
  bucket: string;
}

export function normalizeAdapterConnectionId(value: unknown): ConnectionId {
  return normalizeAdapterRequiredString(value, "Connection id") as ConnectionId;
}

export function normalizeAdapterBucketIdentity(input: {
  connectionId?: unknown;
  bucket?: unknown;
}): AdapterBucketIdentity {
  return {
    connectionId: normalizeAdapterConnectionId(input.connectionId),
    bucket: normalizeAdapterRequiredString(input.bucket, "Bucket"),
  };
}

export function normalizeAdapterObjectIdentity(input: {
  connectionId?: unknown;
  bucket?: unknown;
  key?: unknown;
}): AdapterObjectIdentity {
  return {
    connectionId: normalizeAdapterRequiredString(
      input.connectionId,
      "Connection id",
    ) as ConnectionId,
    bucket: normalizeAdapterRequiredString(input.bucket, "Bucket"),
    key: normalizeAdapterObjectKey(input.key),
  };
}
