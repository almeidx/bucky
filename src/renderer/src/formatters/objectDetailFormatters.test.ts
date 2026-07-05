import { describe, expect, it } from "vitest";
import {
  formatChecksums,
  formatMetadata,
  formatS3UriForDisplay,
  formatTimestamp,
  isMultipartEtag,
} from "./objectDetailFormatters.js";

describe("object detail formatters", () => {
  it("formats S3 URI display values with escaped object keys", () => {
    expect(formatS3UriForDisplay("example-bucket", "reports/raw space.json")).toBe(
      "s3://example-bucket/reports/raw space.json",
    );
    expect(formatS3UriForDisplay("example-bucket", " key ")).toBe(
      "s3://example-bucket/\\u0020key\\u0020",
    );
    expect(formatS3UriForDisplay(undefined, "reports/raw.json")).toBe("");
  });

  it("formats valid timestamps in UTC and leaves invalid values untouched", () => {
    expect(formatTimestamp(undefined)).toBe("");
    expect(formatTimestamp("not-a-date")).toBe("not-a-date");
    expect(formatTimestamp("2026-06-30T09:08:07.000Z")).toBe("2026-06-30 09:08:07");
  });

  it("formats metadata, checksum, and multipart etag labels", () => {
    expect(formatMetadata({ owner: "ops", empty: "" })).toBe("owner=ops, empty=");
    expect(formatMetadata({})).toBe("");
    expect(formatChecksums({ crc32: "abc", sha256: "", sha1: "def" })).toBe("CRC32=abc, SHA1=def");
    expect(formatChecksums()).toBe("");
    expect(isMultipartEtag('"abc-2"')).toBe(true);
    expect(isMultipartEtag('"abc"')).toBe(false);
  });
});
