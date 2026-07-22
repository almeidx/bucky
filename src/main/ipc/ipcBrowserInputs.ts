import type {
  FolderSizeInput,
  ListPrefixInput,
  PresignRequest,
  PreviewRequest,
} from "../../shared/types.js";
import {
  isRecord,
  normalizeBucketName,
  normalizeConnectionId,
  normalizeOptionalContinuationToken,
  normalizeOptionalRequestId,
  normalizePresignExpiry,
  normalizeRequiredObjectKey,
  normalizeRequiredPath,
  normalizeRequiredPrefix,
  normalizeRequiredRequestId,
  normalizeRequiredString,
} from "./ipcBrowserInputPrimitives.js";

const INVALID_LIST_PREFIX_INPUT_ERROR = "Prefix list input must be an object.";
const INVALID_FOLDER_SIZE_INPUT_ERROR = "Folder size input must be an object.";
const INVALID_PREVIEW_INPUT_ERROR = "Preview request input must be an object.";
const INVALID_PRESIGN_INPUT_ERROR = "Presign request input must be an object.";

export {
  normalizeBucketName,
  normalizeConnectionId,
  normalizeRequiredObjectKey,
  normalizeRequiredPath,
  normalizeRequiredRequestId,
  normalizeRequiredString,
};

export function normalizeListPrefixInput(input: unknown): ListPrefixInput {
  if (!isRecord(input)) {
    throw new Error(INVALID_LIST_PREFIX_INPUT_ERROR);
  }
  const request: ListPrefixInput = {
    connectionId: normalizeConnectionId(input.connectionId),
    bucket: normalizeBucketName(input.bucket),
    prefix: normalizeRequiredPrefix(input.prefix),
  };
  const continuationToken = normalizeOptionalContinuationToken(input.continuationToken);
  if (continuationToken) {
    request.continuationToken = continuationToken;
  }
  const requestId = normalizeOptionalRequestId(input.requestId);
  if (requestId) {
    request.requestId = requestId;
  }
  return request;
}

export function normalizeFolderSizeInput(input: unknown): FolderSizeInput {
  if (!isRecord(input)) {
    throw new Error(INVALID_FOLDER_SIZE_INPUT_ERROR);
  }
  return {
    connectionId: normalizeConnectionId(input.connectionId),
    bucket: normalizeBucketName(input.bucket),
    prefix: normalizeRequiredPrefix(input.prefix),
  };
}

export function normalizePreviewRequest(input: unknown): PreviewRequest {
  if (!isRecord(input)) {
    throw new Error(INVALID_PREVIEW_INPUT_ERROR);
  }
  const request: PreviewRequest = {
    connectionId: normalizeConnectionId(input.connectionId),
    bucket: normalizeBucketName(input.bucket),
    key: normalizeRequiredObjectKey(input.key),
  };
  const requestId = normalizeOptionalRequestId(input.requestId);
  if (requestId) {
    request.requestId = requestId;
  }
  return request;
}

export function normalizePresignRequest(input: unknown): PresignRequest {
  if (!isRecord(input)) {
    throw new Error(INVALID_PRESIGN_INPUT_ERROR);
  }
  const request: PresignRequest = {
    connectionId: normalizeConnectionId(input.connectionId),
    bucket: normalizeBucketName(input.bucket),
    key: normalizeRequiredObjectKey(input.key),
    expiresInSeconds: normalizePresignExpiry(input.expiresInSeconds),
  };
  if (typeof input.filename === "string") {
    request.filename = input.filename;
  }
  return request;
}
