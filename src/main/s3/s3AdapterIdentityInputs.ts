import type { ConnectionId } from "../../shared/types.js";
import { normalizeNonEmptyString, normalizeRequiredString } from "../normalization.js";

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
  return normalizeRequiredString(value, "Connection id") as ConnectionId;
}

export function normalizeAdapterBucketIdentity(input: {
  connectionId?: unknown;
  bucket?: unknown;
}): AdapterBucketIdentity {
  return {
    connectionId: normalizeAdapterConnectionId(input.connectionId),
    bucket: normalizeRequiredString(input.bucket, "Bucket"),
  };
}

export function normalizeAdapterObjectIdentity(input: {
  connectionId?: unknown;
  bucket?: unknown;
  key?: unknown;
}): AdapterObjectIdentity {
  return {
    connectionId: normalizeRequiredString(input.connectionId, "Connection id") as ConnectionId,
    bucket: normalizeRequiredString(input.bucket, "Bucket"),
    key: normalizeNonEmptyString(input.key, "Object key"),
  };
}
