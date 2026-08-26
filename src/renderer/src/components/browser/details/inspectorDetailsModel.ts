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
    subtitle: objectParentLabel(details.bucket, details.escapedKey),
    title: objectBasename(details.escapedKey),
    versioningWarning: details.versioningWarning,
  };
}

function detailsSections(details: HeadObjectDetails): InspectorDetailsSection[] {
  const httpFields = optionalDetailsFields(details);
  const overviewFields: InspectorDetailsField[] = [
    { label: "Bucket", value: details.bucket },
    ...optionalField("Size", details.size === undefined ? undefined : formatBytes(details.size)),
    ...optionalField("Last modified", formatTimestamp(details.lastModified)),
    ...optionalField("Content type", details.contentType),
    ...optionalField("Storage class", details.storageClass),
  ];
  const checksum = formatChecksums(details.checksum);
  const integrityFields: InspectorDetailsField[] = [
    ...optionalField("ETag", details.etag),
    ...etagNoteField(details),
    ...optionalField("Checksums", checksum),
  ];
  const metadata = formatMetadata(details.metadata);
  const providerFields: InspectorDetailsField[] = [
    ...optionalField("Bucket region", details.detectedRegion),
    ...optionalField("User metadata", metadata),
    ...tagsField(details),
  ];

  return [
    {
      id: "overview",
      title: "Overview",
      fields: overviewFields,
    },
    {
      id: "address",
      title: "Object address",
      fields: [
        { label: "Key", value: details.escapedKey },
        { label: "S3 URI", value: formatS3UriForDisplay(details.bucket, details.key) },
      ],
    },
    ...(httpFields.length > 0
      ? [{ id: "http" as const, title: "HTTP metadata", fields: httpFields }]
      : []),
    ...(integrityFields.length > 0
      ? [{ id: "integrity" as const, title: "Integrity", fields: integrityFields }]
      : []),
    ...(providerFields.length > 0
      ? [{ id: "provider" as const, title: "Provider data", fields: providerFields }]
      : []),
  ];
}

function optionalField(label: string, value: string | undefined): InspectorDetailsField[] {
  return value ? [{ label, value }] : [];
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
