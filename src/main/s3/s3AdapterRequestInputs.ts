import type {
  ConnectionId,
  ListPrefixInput,
  PresignRequest,
  PreviewRequest,
} from "../../shared/types.js";
import { normalizeAdapterObjectIdentity } from "./s3AdapterIdentityInputs.js";
import {
  isRecord,
  normalizeAdapterContinuationToken,
  normalizeAdapterPrefix,
  normalizeAdapterRequiredString,
} from "./s3AdapterInputPrimitives.js";

export function normalizeAdapterPresignRequest(input: unknown): PresignRequest {
  if (!isRecord(input)) {
    throw new Error("Presign request must be an object.");
  }
  const identity = normalizeAdapterObjectIdentity(input);
  const request: PresignRequest = {
    ...identity,
    expiresInSeconds:
      typeof input.expiresInSeconds === "number" ? input.expiresInSeconds : Number.NaN,
  };
  if (typeof input.filename === "string") {
    request.filename = input.filename;
  }
  return request;
}

export function normalizeAdapterPreviewRequest(input: unknown): PreviewRequest {
  if (!isRecord(input)) {
    throw new Error("Preview request must be an object.");
  }
  return normalizeAdapterObjectIdentity(input);
}

export function normalizeAdapterListPrefixInput(input: unknown): ListPrefixInput {
  if (!isRecord(input)) {
    throw new Error("Prefix list input must be an object.");
  }
  const normalized: ListPrefixInput = {
    connectionId: normalizeAdapterRequiredString(
      input.connectionId,
      "Connection id",
    ) as ConnectionId,
    bucket: normalizeAdapterRequiredString(input.bucket, "Bucket"),
    prefix: normalizeAdapterPrefix(input.prefix),
  };
  if (input.continuationToken !== undefined) {
    normalized.continuationToken = normalizeAdapterContinuationToken(input.continuationToken);
  }
  return normalized;
}

export function normalizeAdapterRecursiveListInput(input: {
  connectionId?: unknown;
  bucket?: unknown;
  prefix?: unknown;
}): Pick<ListPrefixInput, "connectionId" | "bucket" | "prefix"> {
  return {
    connectionId: normalizeAdapterRequiredString(
      input.connectionId,
      "Connection id",
    ) as ConnectionId,
    bucket: normalizeAdapterRequiredString(input.bucket, "Bucket"),
    prefix: normalizeAdapterPrefix(input.prefix),
  };
}

export function normalizeAdapterDirectJumpInput(input: {
  connectionId?: unknown;
  bucket?: unknown;
  input?: unknown;
}): { connectionId: ConnectionId; bucket: string; input: string } {
  if (typeof input.input !== "string") {
    throw new Error("Path must be a string.");
  }
  return {
    connectionId: normalizeAdapterRequiredString(
      input.connectionId,
      "Connection id",
    ) as ConnectionId,
    bucket: normalizeAdapterRequiredString(input.bucket, "Bucket"),
    input: input.input,
  };
}
