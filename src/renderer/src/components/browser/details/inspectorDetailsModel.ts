import { formatBytes } from "../../../../../shared/model.js";
import type { HeadObjectDetails } from "../../../../../shared/types.js";
import {
  formatChecksums,
  formatMetadata,
  formatObjectKindLabel,
  formatS3UriForDisplay,
  formatTimestamp,
  isMultipartEtag,
} from "../../../formatters.js";

export interface InspectorDetailsModel {
  fields: InspectorDetailsField[];
  kindLabel: string;
  title: string;
  versioningWarning?: string;
}

export interface InspectorDetailsField {
  label: string;
  value: string;
}

export function buildInspectorDetailsModel(details: HeadObjectDetails): InspectorDetailsModel {
  const fields: InspectorDetailsField[] = [
    { label: "Bucket", value: details.bucket },
    { label: "Raw key", value: details.key },
    { label: "S3 URI", value: formatS3UriForDisplay(details.bucket, details.key) },
    { label: "Escaped key", value: details.escapedKey },
    { label: "Size", value: formatBytes(details.size) },
    { label: "Last modified", value: formatTimestamp(details.lastModified) },
    { label: "Storage class", value: details.storageClass ?? "" },
    { label: "Content type", value: details.contentType ?? "" },
    ...optionalDetailsFields(details),
    { label: "ETag", value: details.etag ?? "" },
    ...etagNoteField(details),
    { label: "Checksums", value: formatChecksums(details.checksum) },
    { label: "Bucket region", value: details.detectedRegion ?? "" },
    { label: "User metadata", value: formatMetadata(details.metadata) },
    ...tagsField(details),
  ];

  return {
    fields,
    kindLabel: formatObjectKindLabel(details.key, details.contentType),
    title: details.key,
    versioningWarning: details.versioningWarning,
  };
}

function optionalDetailsFields(details: HeadObjectDetails): InspectorDetailsField[] {
  const fields: InspectorDetailsField[] = [];
  if (details.contentDisposition) {
    fields.push({ label: "Content disposition", value: details.contentDisposition });
  }
  if (details.contentEncoding) {
    fields.push({ label: "Content encoding", value: details.contentEncoding });
  }
  if (details.cacheControl) {
    fields.push({ label: "Cache control", value: details.cacheControl });
  }
  return fields;
}

function etagNoteField(details: Pick<HeadObjectDetails, "etag">): InspectorDetailsField[] {
  return isMultipartEtag(details.etag)
    ? [{ label: "ETag note", value: "Multipart ETag; not a whole-file MD5 checksum." }]
    : [];
}

function tagsField(details: Pick<HeadObjectDetails, "tags">): InspectorDetailsField[] {
  return details.tags !== undefined
    ? [{ label: "Tags", value: formatMetadata(details.tags) || "None" }]
    : [];
}
