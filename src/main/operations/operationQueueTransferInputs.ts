import { isRecord } from "../../shared/guards.js";
import type {
  ConnectionId,
  ConflictPolicy,
  DownloadPathLayout,
  DownloadRequest,
  UploadRequest,
} from "../../shared/types.js";
import { normalizeRequiredString } from "../normalization.js";
import {
  normalizeObjectKeyArray,
  normalizePrefixArray,
  normalizeRemoteConflictPolicy,
} from "./operationQueueInputPrimitives.js";

export function normalizeDownloadInput(input: unknown): DownloadRequest {
  if (!isRecord(input)) {
    throw new Error("Download input must be an object.");
  }
  const request: DownloadRequest = {
    connectionId: normalizeRequiredString(input.connectionId, "Connection id") as ConnectionId,
    bucket: normalizeRequiredString(input.bucket, "Bucket"),
    keys: normalizeObjectKeyArray(input.keys, "Download keys"),
    prefixes: normalizePrefixArray(input.prefixes, "Download prefixes"),
    conflictPolicy: normalizeConflictPolicy(input.conflictPolicy),
  };
  const destination = normalizeOptionalDownloadDestination(input.destination);
  if (destination) {
    request.destination = destination;
  }
  const destinationKind = normalizeDownloadDestinationKind(input.destinationKind);
  if (destinationKind) {
    request.destinationKind = destinationKind;
  }
  const pathLayout = normalizeDownloadPathLayout(input.pathLayout);
  if (pathLayout) {
    request.pathLayout = pathLayout;
  }
  if (request.keys.length === 0 && request.prefixes.length === 0) {
    throw new Error("Download request must include at least one key or prefix.");
  }
  return request;
}

export function normalizeUploadInput(input: unknown): UploadRequest {
  if (!isRecord(input)) {
    throw new Error("Upload input must be an object.");
  }
  const request: UploadRequest = {
    connectionId: normalizeRequiredString(input.connectionId, "Connection id") as ConnectionId,
    bucket: normalizeRequiredString(input.bucket, "Bucket"),
    prefix: normalizeUploadPrefix(input.prefix),
    paths: normalizeUploadPathArray(input.paths),
    conflictPolicy: normalizeRemoteConflictPolicy(input.conflictPolicy),
  };
  if (request.paths.length === 0) {
    throw new Error("Upload request must include at least one local path.");
  }
  return request;
}

function normalizeOptionalDownloadDestination(value: unknown): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    throw new Error("Download destination must be a string.");
  }
  return value.trim() ? value : undefined;
}

function normalizeUploadPrefix(value: unknown): string {
  if (value === undefined) {
    return "";
  }
  if (typeof value !== "string") {
    throw new Error("Upload prefix must be a string.");
  }
  return value.replace(/^\/+/u, "");
}

function normalizeUploadPathArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    throw new Error("Upload paths must be an array.");
  }
  return value.map((item) => {
    if (typeof item !== "string") {
      throw new Error("Upload paths must contain only strings.");
    }
    if (!item.trim()) {
      throw new Error("Upload paths must not contain empty paths.");
    }
    return item;
  });
}

function normalizeConflictPolicy(value: unknown): ConflictPolicy {
  if (
    value !== "ask" &&
    value !== "overwrite" &&
    value !== "skip" &&
    value !== "rename" &&
    value !== "cancel"
  ) {
    throw new Error("Download conflict policy is invalid.");
  }
  return value;
}

function normalizeDownloadDestinationKind(value: unknown): DownloadRequest["destinationKind"] {
  if (value === undefined) {
    return undefined;
  }
  if (value !== "directory" && value !== "file") {
    throw new Error("Download destination kind is invalid.");
  }
  return value;
}

function normalizeDownloadPathLayout(value: unknown): DownloadPathLayout | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value !== "selection" && value !== "bucket") {
    throw new Error("Download path layout is invalid.");
  }
  return value;
}
