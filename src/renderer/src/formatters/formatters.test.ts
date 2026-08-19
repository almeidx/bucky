import { describe, expect, it } from "vitest";
import type { ObjectRow } from "../../../shared/types.js";
import { formatItemCount, formatSelectionCount, pluralize } from "./countFormatters.js";
import {
  formatChecksums,
  formatMetadata,
  formatS3UriForDisplay,
  formatTimestamp,
  isMultipartEtag,
} from "./objectDetailFormatters.js";
import {
  formatObjectKindLabel,
  formatRowStatus,
  formatRowType,
  formatRowTypeForDisplay,
} from "./objectRowFormatters.js";

function row(patch: Partial<ObjectRow> = {}): ObjectRow {
  return {
    displayName: "manifest.json",
    id: "object:manifest.json",
    key: "manifest.json",
    type: "object",
    ...patch,
  };
}

function normalizedError(): ObjectRow["error"] {
  return {
    category: "access-denied",
    hint: "Check credentials.",
    message: "Access denied",
    title: "Access denied",
  };
}

describe("count formatters", () => {
  it.each([
    { count: 1, expected: "1 bucket", plural: undefined, singular: "bucket" },
    { count: 2, expected: "2 buckets", plural: undefined, singular: "bucket" },
    { count: 3, expected: "3 prefixes", plural: "prefixes", singular: "prefix" },
  ])("pluralizes $count $singular as $expected", ({ count, expected, plural, singular }) => {
    expect(plural ? pluralize(count, singular, plural) : pluralize(count, singular)).toBe(expected);
  });

  it.each([
    { count: 1, expected: "1 item" },
    { count: 12_345, expected: "12,345 items" },
  ])("formats an item count of $count as $expected", ({ count, expected }) => {
    expect(formatItemCount(count)).toBe(expected);
  });

  it.each([
    { count: 0, expected: "No selection" },
    { count: 1, expected: "1 selected" },
    { count: 1_234, expected: "1,234 selected" },
  ])("formats a selection count of $count as $expected", ({ count, expected }) => {
    expect(formatSelectionCount(count)).toBe(expected);
  });
});

describe("object detail formatters", () => {
  it.each([
    {
      bucket: "example-bucket",
      expected: "s3://example-bucket/reports/raw space.json",
      key: "reports/raw space.json",
    },
    {
      bucket: "example-bucket",
      expected: "s3://example-bucket/\\u0020key\\u0020",
      key: " key ",
    },
    { bucket: undefined, expected: "", key: "reports/raw.json" },
  ])("formats the S3 URI for $key as $expected", ({ bucket, expected, key }) => {
    expect(formatS3UriForDisplay(bucket, key)).toBe(expected);
  });

  it.each([
    { expected: "", value: undefined },
    { expected: "not-a-date", value: "not-a-date" },
    { expected: "2026-06-30 09:08:07", value: "2026-06-30T09:08:07.000Z" },
  ])("formats the timestamp $value in UTC as $expected", ({ expected, value }) => {
    expect(formatTimestamp(value)).toBe(expected);
  });

  it.each<{ expected: string; input: Record<string, string> }>([
    { expected: "owner=ops, empty=", input: { owner: "ops", empty: "" } },
    { expected: "", input: {} },
  ])("formats metadata as $expected", ({ expected, input }) => {
    expect(formatMetadata(input)).toBe(expected);
  });

  it.each([
    { expected: "CRC32=abc, SHA1=def", input: { crc32: "abc", sha256: "", sha1: "def" } },
    { expected: "", input: undefined },
  ])("formats checksums as $expected, skipping empty values", ({ expected, input }) => {
    expect(formatChecksums(input)).toBe(expected);
  });

  it.each([
    { etag: '"abc-2"', expected: true },
    { etag: '"abc"', expected: false },
  ])("detects multipart etag $etag as $expected", ({ etag, expected }) => {
    expect(isMultipartEtag(etag)).toBe(expected);
  });
});

describe("object row formatters", () => {
  it.each([
    { expected: "Prefix", type: "prefix" as const },
    { expected: "Object", type: "object" as const },
    { expected: "Folder marker", type: "folder-marker" as const },
  ])("labels row type $type as $expected", ({ expected, type }) => {
    expect(formatRowType(type)).toBe(expected);
  });

  it.each([
    { expected: "Prefix", patch: { type: "prefix" as const } },
    { expected: "JSON file", patch: { key: "manifest.json" } },
  ])("labels the display type of a row as $expected", ({ expected, patch }) => {
    expect(formatRowTypeForDisplay(row(patch))).toBe(expected);
  });

  it.each([
    { contentType: "application/vnd.api+json", expected: "JSON file", key: "data.payload" },
    { contentType: undefined, expected: "Markdown", key: "readme.md" },
    { contentType: undefined, expected: "MDX", key: "page.mdx" },
    { contentType: "image/png", expected: "PNG image", key: "photo.bin" },
    { contentType: "text/plain; charset=utf-8", expected: "Plain text", key: "notes.txt" },
    { contentType: undefined, expected: "Object", key: "archive.bin" },
  ])("classifies $key as $expected", ({ contentType, expected, key }) => {
    expect(formatObjectKindLabel(key, contentType)).toBe(expected);
  });

  it.each([
    { expected: "Warning", patch: { status: "warning" as const } },
    {
      expected: "Error: Access denied",
      patch: { error: normalizedError(), status: "error" as const },
    },
  ])("formats the row status as $expected", ({ expected, patch }) => {
    expect(formatRowStatus(row(patch))).toBe(expected);
  });
});
