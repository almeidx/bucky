import type { HeadObjectDetails, ObjectRow, RowType } from "./types.js";
import { escapeUnsafeDisplayText } from "./modelTextEscaping.js";

export { localRelativePathForKey, sanitizeLocalPathSegment } from "./modelLocalPaths.js";
export { sanitizeControlText } from "./modelTextEscaping.js";

export function escapeKeyForDisplay(key: string): string {
  return escapeUnsafeDisplayText(key, { escapeEdgeSpaces: true });
}

export function displayNameForKey(key: string, prefix: string, type: RowType): string {
  const normalized = key.startsWith(prefix) ? key.slice(prefix.length) : key;
  let displayName: string;
  if (type === "prefix") {
    displayName = normalized.endsWith("/") ? normalized.slice(0, -1) || "/" : normalized || "/";
  } else if (type === "folder-marker") {
    const withoutTrailing = normalized.endsWith("/") ? normalized.slice(0, -1) : normalized;
    displayName = withoutTrailing || "/";
  } else {
    const parts = normalized.split("/");
    displayName = parts.at(-1) || normalized || key;
  }
  return escapeRowDisplayName(displayName);
}

export function makeObjectRow(input: {
  key: string;
  prefix: string;
  type: RowType;
  size?: number;
  lastModified?: string;
  etag?: string;
  storageClass?: string;
  contentType?: string;
}): ObjectRow {
  return {
    id: `${input.type}:${input.key}`,
    type: input.type,
    key: input.key,
    displayName: displayNameForKey(input.key, input.prefix, input.type),
    size: input.size,
    lastModified: input.lastModified,
    etag: input.etag,
    storageClass: input.storageClass,
    contentType: input.contentType,
  };
}

export function objectDetailsToInspector(input: {
  bucket: string;
  key: string;
  size?: number;
  lastModified?: string;
  etag?: string;
  checksum?: Record<string, string>;
  storageClass?: string;
  contentType?: string;
  contentDisposition?: string;
  contentEncoding?: string;
  cacheControl?: string;
  metadata?: Record<string, string>;
  tags?: Record<string, string>;
  versioningWarning?: string;
  detectedRegion?: string;
}): HeadObjectDetails {
  return {
    bucket: input.bucket,
    key: input.key,
    escapedKey: escapeKeyForDisplay(input.key),
    s3Uri: `s3://${input.bucket}/${input.key}`,
    size: input.size,
    lastModified: input.lastModified,
    etag: input.etag,
    checksum: input.checksum,
    storageClass: input.storageClass,
    contentType: input.contentType,
    contentDisposition: input.contentDisposition,
    contentEncoding: input.contentEncoding,
    cacheControl: input.cacheControl,
    metadata: input.metadata ?? {},
    tags: input.tags,
    versioningWarning: input.versioningWarning,
    detectedRegion: input.detectedRegion,
  };
}

function escapeRowDisplayName(value: string): string {
  return escapeUnsafeDisplayText(value, { escapeEdgeSpaces: true });
}
