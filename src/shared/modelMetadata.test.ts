import { describe, expect, it } from "vitest";
import {
  metadataRewriteRestoreWarning,
  normalizeUserMetadataKey,
  normalizeUserMetadataRecord,
  validateMetadataRewrite,
  validateObjectTags,
} from "./modelMetadata.js";
import type { PresignRequest } from "./types.js";

describe("shared model metadata and tag helpers", () => {
  it("treats system metadata fields as rewrite changes", () => {
    const warnings = validateMetadataRewrite({
      connectionId: "conn" as PresignRequest["connectionId"],
      bucket: "bucket",
      key: "key",
      contentDisposition: "attachment",
      userMetadata: {},
    });

    expect(warnings).toContain(
      "Changing system or user metadata has no in-place API; Bucky rewrites the object server-side with CopyObject and MetadataDirective=REPLACE. This may change the ETag and creates a new version on versioned buckets.",
    );
    expect(warnings).not.toContain("No metadata changes were provided.");
  });

  it("warns when metadata rewrite has no actual changes", () => {
    expect(
      validateMetadataRewrite({
        connectionId: "conn" as PresignRequest["connectionId"],
        bucket: "bucket",
        key: "key",
        userMetadata: {},
      }),
    ).toContain("No metadata changes were provided.");
  });

  it("validates user metadata keys before rewrite", () => {
    expect(normalizeUserMetadataKey(" x-amz-meta-Owner ")).toBe("Owner");
    expect(normalizeUserMetadataRecord({ " x-amz-meta-owner ": "ops" })).toEqual({
      owner: "ops",
    });
    expect(
      validateMetadataRewrite({
        connectionId: "conn" as PresignRequest["connectionId"],
        bucket: "bucket",
        key: "key",
        userMetadata: { " ": "ops" },
      }),
    ).toContain("User metadata keys cannot be empty.");
    expect(
      validateMetadataRewrite({
        connectionId: "conn" as PresignRequest["connectionId"],
        bucket: "bucket",
        key: "key",
        userMetadata: { "x-amz-meta-owner": "ops", owner: "platform" },
      }),
    ).toContain("User metadata keys are case-insensitive and must be unique.");
    expect(
      validateMetadataRewrite({
        connectionId: "conn" as PresignRequest["connectionId"],
        bucket: "bucket",
        key: "key",
        userMetadata: null as unknown as Record<string, string>,
      }),
    ).toContain("User metadata must be an object.");
    expect(
      validateMetadataRewrite({
        connectionId: "conn" as PresignRequest["connectionId"],
        bucket: "bucket",
        key: "key",
        userMetadata: ["owner=ops"] as unknown as Record<string, string>,
      }),
    ).toContain("User metadata must be an object.");
    expect(
      validateMetadataRewrite({
        connectionId: "conn" as PresignRequest["connectionId"],
        bucket: "bucket",
        key: "key",
        userMetadata: { owner: 123 as unknown as string },
      }),
    ).toContain("User metadata values must be strings.");
  });

  it("warns when metadata rewrite targets restore-required archive storage", () => {
    expect(metadataRewriteRestoreWarning("DEEP_ARCHIVE")).toContain("restored first");
    expect(metadataRewriteRestoreWarning("Glacier Flexible Retrieval")).toContain("restored first");
    expect(metadataRewriteRestoreWarning("GLACIER_IR")).toBeUndefined();
    expect(metadataRewriteRestoreWarning("Standard")).toBeUndefined();
    expect(
      validateMetadataRewrite({
        connectionId: "conn" as PresignRequest["connectionId"],
        bucket: "bucket",
        key: "archive.bin",
        storageClass: "DEEP_ARCHIVE",
        contentType: "application/octet-stream",
        userMetadata: {},
      }),
    ).toContain(
      "Metadata rewrite is unavailable for DEEP_ARCHIVE objects until they are restored first.",
    );
  });

  it("validates S3 object tag limits before writes", () => {
    expect(
      validateObjectTags(
        Object.fromEntries(Array.from({ length: 11 }, (_, index) => [`k${index}`, "v"])),
      ),
    ).toEqual([expect.stringContaining("at most 10 tags")]);
    expect(validateObjectTags({ "": "value" })).toEqual(["Tag keys cannot be empty."]);
    expect(validateObjectTags({ Env: "stage", env: "prod" })).toEqual([
      "Tag keys are case-insensitive and must be unique.",
    ]);
    expect(validateObjectTags({ "x-amz-meta-env": "stage", env: "prod" })).toEqual([]);
    expect(validateObjectTags(null)).toEqual(["Tags must be an object."]);
    expect(validateObjectTags(["env=prod"])).toEqual(["Tags must be an object."]);
    expect(validateObjectTags({ env: 123 as unknown as string })).toEqual([
      "Tag values must be strings.",
    ]);
    expect(validateObjectTags({ env: "prod" })).toEqual([]);
  });
});
