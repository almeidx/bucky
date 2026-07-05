import { describe, expect, it } from "vitest";
import { normalizeError } from "./errors.js";

describe("normalizeError access denied hints", () => {
  it.each([
    ["list prefix", "s3:ListBucket"],
    ["list buckets", "s3:ListAllMyBuckets"],
    ["head bucket", "s3:HeadBucket"],
    ["download object", "s3:GetObject"],
    ["upload object", "s3:PutObject"],
    ["delete", "s3:DeleteObject"],
    ["tag-edit", "s3:PutObjectTagging"],
    ["metadata-rewrite", "s3:PutObject"],
    ["rename", "s3:DeleteObject"],
    ["unclassified operation", "specific S3 action"],
  ])("includes operation-specific IAM hints for %s", (operation, action) => {
    const result = normalizeError(
      {
        name: "AccessDenied",
        message: "Access denied",
        $metadata: { httpStatusCode: 403 },
      },
      operation,
    );

    expect(result.hint).toContain(action);
  });

  it("includes copy and cleanup permissions for rename and move access denials", () => {
    const result = normalizeError(
      {
        name: "AccessDenied",
        message: "Access denied",
        $metadata: { httpStatusCode: 403 },
      },
      "rename object",
    );

    expect(result.hint).toContain("CopyObject-style move permissions");
    expect(result.hint).toContain("s3:GetObject");
    expect(result.hint).toContain("s3:PutObject");
    expect(result.hint).toContain("s3:DeleteObject");
  });
});
