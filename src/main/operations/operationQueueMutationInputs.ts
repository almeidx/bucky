import { isRecord } from "../../shared/guards.js";
import { normalizeUserMetadataKey } from "../../shared/modelMetadata.js";
import type { ConnectionId, MetadataRewriteInput } from "../../shared/types.js";
import {
  normalizeNonEmptyString,
  normalizeOptionalTrimmedString,
  normalizeRequiredString,
} from "../normalization.js";
import {
  normalizeObjectKeyArray,
  normalizePrefixArray,
  normalizeStringRecord,
} from "./operationQueueInputPrimitives.js";

export interface TagEditInput {
  connectionId: ConnectionId;
  bucket: string;
  key: string;
  tags: Record<string, string>;
}

export interface DeleteInput {
  connectionId: ConnectionId;
  bucket: string;
  keys: string[];
  prefixes: string[];
}

export function normalizeTagEditInput(input: unknown): TagEditInput {
  if (!isRecord(input)) {
    throw new Error("Tag edit input must be an object.");
  }
  return {
    connectionId: normalizeRequiredString(input.connectionId, "Connection id") as ConnectionId,
    bucket: normalizeRequiredString(input.bucket, "Bucket"),
    key: normalizeNonEmptyString(input.key, "Object key"),
    tags: normalizeStringRecord(input.tags, "Tags", { rejectEmptyKeys: false }),
  };
}

export function normalizeDeleteInput(input: unknown): DeleteInput {
  if (!isRecord(input)) {
    throw new Error("Delete input must be an object.");
  }
  const request: DeleteInput = {
    connectionId: normalizeRequiredString(input.connectionId, "Connection id") as ConnectionId,
    bucket: normalizeRequiredString(input.bucket, "Bucket"),
    keys: normalizeObjectKeyArray(input.keys, "Delete keys"),
    prefixes: normalizePrefixArray(input.prefixes, "Delete prefixes"),
  };
  if (request.keys.length === 0 && request.prefixes.length === 0) {
    throw new Error("Delete request must include at least one key or prefix.");
  }
  return request;
}

export function normalizeMetadataRewriteInput(input: unknown): MetadataRewriteInput {
  if (!isRecord(input)) {
    throw new Error("Metadata rewrite input must be an object.");
  }
  return {
    connectionId: normalizeRequiredString(input.connectionId, "Connection id") as ConnectionId,
    bucket: normalizeRequiredString(input.bucket, "Bucket"),
    key: normalizeNonEmptyString(input.key, "Object key"),
    storageClass: normalizeOptionalTrimmedString(input.storageClass),
    contentType: normalizeOptionalTrimmedString(input.contentType),
    contentDisposition: normalizeOptionalTrimmedString(input.contentDisposition),
    contentEncoding: normalizeOptionalTrimmedString(input.contentEncoding),
    cacheControl: normalizeOptionalTrimmedString(input.cacheControl),
    userMetadata: normalizeStringRecord(input.userMetadata, "User metadata", {
      rejectEmptyKeys: true,
      trimKeys: true,
      caseInsensitiveKeys: true,
      normalizeKey: normalizeUserMetadataKey,
    }),
  };
}
