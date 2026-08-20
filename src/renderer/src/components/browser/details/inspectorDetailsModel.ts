import { formatBytes } from "../../../../../shared/modelFormatting.js";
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
  sections: InspectorDetailsSection[];
  subtitle: string;
  title: string;
  versioningWarning?: string;
}

export interface InspectorDetailsSection {
  fields: InspectorDetailsField[];
  id: "address" | "http" | "integrity" | "overview" | "provider";
  title: string;
}

export interface InspectorDetailsField {
  label: string;
  value: string;
}

export function buildInspectorDetailsModel(details: HeadObjectDetails): InspectorDetailsModel {
  const sections = detailsSections(details);

  return {
    fields: sections.flatMap((section) => section.fields),
    kindLabel: formatObjectKindLabel(details.key, details.contentType),
    sections,
    subtitle: objectParentLabel(details.bucket, details.key),
    title: objectBasename(details.key),
    versioningWarning: details.versioningWarning,
  };
}

function detailsSections(details: HeadObjectDetails): InspectorDetailsSection[] {
  const httpFields = optionalDetailsFields(details);
  return [
    {
      id: "overview",
      title: "Overview",
      fields: [
        { label: "Bucket", value: details.bucket },
        { label: "Size", value: formatBytes(details.size) },
        { label: "Last modified", value: formatTimestamp(details.lastModified) },
        { label: "Content type", value: optionalValue(details.contentType) },
        { label: "Storage class", value: optionalValue(details.storageClass) },
      ],
    },
    {
      id: "address",
      title: "Object address",
      fields: [
        { label: "Raw key", value: details.key },
        { label: "S3 URI", value: formatS3UriForDisplay(details.bucket, details.key) },
        { label: "Escaped key", value: details.escapedKey },
      ],
    },
    ...(httpFields.length > 0
      ? [{ id: "http" as const, title: "HTTP metadata", fields: httpFields }]
      : []),
    {
      id: "integrity",
      title: "Integrity",
      fields: [
        { label: "ETag", value: optionalValue(details.etag) },
        ...etagNoteField(details),
        { label: "Checksums", value: optionalValue(formatChecksums(details.checksum)) },
      ],
    },
    {
      id: "provider",
      title: "Provider data",
      fields: [
        { label: "Bucket region", value: optionalValue(details.detectedRegion) },
        { label: "User metadata", value: optionalValue(formatMetadata(details.metadata)) },
        ...tagsField(details),
      ],
    },
  ];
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

function objectBasename(key: string): string {
  const segments = key.split("/").filter(Boolean);
  return segments.at(-1) ?? key;
}

function objectParentLabel(bucket: string, key: string): string {
  const separatorIndex = key.lastIndexOf("/");
  const parent = separatorIndex >= 0 ? key.slice(0, separatorIndex + 1) : "Bucket root";
  return `${bucket} · ${parent}`;
}

function optionalValue(value: string | undefined): string {
  return value || "Not set";
}
