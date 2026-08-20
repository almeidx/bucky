import { escapeKeyForDisplay } from "../../../shared/modelObjectRows.js";

export function formatS3UriForDisplay(bucket: string | undefined, key: string): string {
  return bucket ? `s3://${bucket}/${escapeKeyForDisplay(key)}` : "";
}

export function formatTimestamp(value: string | undefined): string {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return [
    [
      padDatePart(date.getUTCFullYear(), 4),
      padDatePart(date.getUTCMonth() + 1),
      padDatePart(date.getUTCDate()),
    ].join("-"),
    [
      padDatePart(date.getUTCHours()),
      padDatePart(date.getUTCMinutes()),
      padDatePart(date.getUTCSeconds()),
    ].join(":"),
  ].join(" ");
}

export function formatMetadata(input: Record<string, string>): string {
  const entries = Object.entries(input);
  return entries.length === 0 ? "" : entries.map(([key, value]) => `${key}=${value}`).join(", ");
}

export function formatChecksums(input?: Record<string, string>): string {
  if (!input) {
    return "";
  }
  return Object.entries(input)
    .filter(([, value]) => Boolean(value))
    .map(([key, value]) => `${key.toUpperCase()}=${value}`)
    .join(", ");
}

export function isMultipartEtag(etag?: string): boolean {
  return Boolean(etag && /-[1-9]\d*"?$/u.test(etag));
}

function padDatePart(value: number, length = 2): string {
  return value.toString().padStart(length, "0");
}
