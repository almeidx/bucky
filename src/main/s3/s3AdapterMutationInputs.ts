import { Readable } from "node:stream";
import { createObjectKey } from "../../shared/modelCreateObject.js";
import type { ConnectionId, CreateObjectKind, CreateObjectRequest } from "../../shared/types.js";
import { normalizeAdapterObjectIdentity } from "./s3AdapterIdentityInputs.js";
import {
  normalizeAdapterObjectKey,
  normalizeAdapterRequiredString,
} from "./s3AdapterInputPrimitives.js";

export interface AdapterCopyInput {
  connectionId: ConnectionId;
  sourceBucket: string;
  sourceKey: string;
  destinationBucket: string;
  destinationKey: string;
  size?: number;
  abortSignal?: AbortSignal;
}

export interface AdapterPutObjectInput {
  connectionId: ConnectionId;
  bucket: string;
  key: string;
  body: Readable;
  size?: number;
  abortSignal?: AbortSignal;
}

export interface AdapterDeleteInput {
  connectionId: ConnectionId;
  bucket: string;
  keys: string[];
}

export function normalizeAdapterCreateObjectInput(input: CreateObjectRequest): CreateObjectRequest {
  const kind = normalizeCreateObjectKind(input.kind);
  const identity = normalizeAdapterObjectIdentity({
    connectionId: input.connectionId,
    bucket: input.bucket,
    key: createObjectKey(input.prefix, input.name, kind),
  });
  if (input.conflictPolicy !== "cancel") {
    throw new Error("Create object conflict policy must be cancel.");
  }
  return {
    connectionId: identity.connectionId,
    bucket: identity.bucket,
    prefix: input.prefix,
    name: input.name,
    kind,
    conflictPolicy: "cancel",
  };
}

function normalizeCreateObjectKind(value: unknown): CreateObjectKind {
  if (value !== "folder" && value !== "text-file") {
    throw new Error("Create object kind must be folder or text-file.");
  }
  return value;
}

export function normalizeAdapterCopyInput(input: AdapterCopyInput): AdapterCopyInput {
  const source = normalizeAdapterObjectIdentity({
    connectionId: input.connectionId,
    bucket: input.sourceBucket,
    key: input.sourceKey,
  });
  const destination = normalizeAdapterObjectIdentity({
    connectionId: source.connectionId,
    bucket: input.destinationBucket,
    key: input.destinationKey,
  });
  return {
    connectionId: source.connectionId,
    sourceBucket: source.bucket,
    sourceKey: source.key,
    destinationBucket: destination.bucket,
    destinationKey: destination.key,
    size: input.size,
    abortSignal: input.abortSignal,
  };
}

export function normalizeAdapterPutObjectInput(
  input: AdapterPutObjectInput,
): AdapterPutObjectInput {
  const identity = normalizeAdapterObjectIdentity(input);
  if (!(input.body instanceof Readable)) {
    throw new Error("Upload body must be a readable stream.");
  }
  const normalized: AdapterPutObjectInput = {
    ...identity,
    body: input.body,
    abortSignal: input.abortSignal,
  };
  if (input.size !== undefined) {
    if (typeof input.size !== "number" || !Number.isFinite(input.size) || input.size < 0) {
      throw new Error("Upload size must be a non-negative number.");
    }
    normalized.size = input.size;
  }
  return normalized;
}

export function normalizeAdapterDeleteInput(input: AdapterDeleteInput): AdapterDeleteInput {
  const identity = {
    connectionId: normalizeAdapterRequiredString(
      input.connectionId,
      "Connection id",
    ) as ConnectionId,
    bucket: normalizeAdapterRequiredString(input.bucket, "Bucket"),
  };
  if (!Array.isArray(input.keys)) {
    throw new Error("Delete keys must be an array.");
  }
  if (input.keys.length === 0) {
    throw new Error("Delete keys must not be empty.");
  }
  return {
    ...identity,
    keys: input.keys.map((key) => normalizeAdapterObjectKey(key)),
  };
}
