import { describe, expect, it } from "vitest";
import { manualBucketInputError, normalizeManualBucketName } from "./dialogHelpers.js";

describe("manual bucket input parsing", () => {
  it.each([
    [" reports ", "reports"],
    ["s3://reports/archive/2026.csv", "reports"],
    ["S3://reports/archive/2026.csv", "reports"],
    ["s3://reports%2Darchive/path", "reports-archive"],
  ])("normalizes %s to %s", (input, expected) => {
    expect(normalizeManualBucketName(input)).toBe(expected);
    expect(manualBucketInputError(input)).toBeUndefined();
  });

  it.each([
    ["", "Enter a bucket name or an s3:// URI."],
    ["s3://", "Include a bucket name after s3://."],
    ["reports/archive", "Use a bucket name without a path, or start an S3 URI with s3://."],
    ["https://reports/archive", "Use a bucket name or an s3:// URI."],
    ["s3://bad%ZZ/path", "Use valid percent-encoding in the bucket name."],
    ["s3://reports%2Farchive/path", "Use one bucket name without spaces or URI punctuation."],
  ])("rejects %s with a precise error", (input, expected) => {
    expect(normalizeManualBucketName(input)).toBe("");
    expect(manualBucketInputError(input)).toBe(expected);
  });
});
