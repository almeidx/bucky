import { describe, expect, it } from "vitest";
import { SINGLE_COPY_LIMIT_BYTES } from "../../shared/constants.js";
import {
  normalizeAdapterBucketIdentity,
  normalizeAdapterConnectionId,
  normalizeAdapterObjectIdentity,
} from "./s3AdapterIdentityInputs.js";
import { normalizeRequiredString } from "../normalization.js";
import { normalizeMultipartCopyThresholdBytes } from "./s3AdapterInputPrimitives.js";
import {
  normalizeAdapterDirectJumpInput,
  normalizeAdapterListPrefixInput,
  normalizeAdapterPresignRequest,
  normalizeAdapterPreviewRequest,
  normalizeAdapterRecursiveListInput,
} from "./s3AdapterRequestInputs.js";

describe("s3AdapterInputs", () => {
  it("normalizes identity inputs while preserving literal object keys", () => {
    expect(normalizeAdapterConnectionId(" conn ")).toBe("conn");
    expect(
      normalizeAdapterBucketIdentity({
        connectionId: " conn ",
        bucket: " bucket ",
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
    });
    expect(
      normalizeAdapterObjectIdentity({
        connectionId: " conn ",
        bucket: " bucket ",
        key: " report.txt ",
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
      key: " report.txt ",
    });
  });

  it("rejects malformed identity inputs", () => {
    expect(() => normalizeAdapterConnectionId(" ")).toThrow("Connection id must not be empty.");
    expect(() =>
      normalizeAdapterBucketIdentity({ connectionId: "conn", bucket: ["bucket"] }),
    ).toThrow("Bucket must be a string.");
    expect(() =>
      normalizeAdapterObjectIdentity({ connectionId: "conn", bucket: "bucket", key: "" }),
    ).toThrow("Object key must not be empty.");
  });

  it("normalizes presign, preview, list, recursive-list, and direct-jump inputs", () => {
    expect(
      normalizeAdapterPresignRequest({
        connectionId: " conn ",
        bucket: " bucket ",
        key: " object.txt ",
        expiresInSeconds: "900",
        filename: 123,
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
      key: " object.txt ",
      expiresInSeconds: Number.NaN,
    });
    expect(
      normalizeAdapterPresignRequest({
        connectionId: "conn",
        bucket: "bucket",
        key: "object.txt",
        expiresInSeconds: 900,
        filename: "download.txt",
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
      key: "object.txt",
      expiresInSeconds: 900,
      filename: "download.txt",
    });
    expect(
      normalizeAdapterPreviewRequest({
        connectionId: " conn ",
        bucket: " bucket ",
        key: " object.txt ",
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
      key: " object.txt ",
    });
    expect(
      normalizeAdapterListPrefixInput({
        connectionId: " conn ",
        bucket: " bucket ",
        prefix: " logs/ ",
        continuationToken: " next ",
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
      prefix: " logs/ ",
      continuationToken: "next",
    });
    expect(
      normalizeAdapterRecursiveListInput({
        connectionId: " conn ",
        bucket: " bucket ",
        prefix: " logs/ ",
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
      prefix: " logs/ ",
    });
    expect(
      normalizeAdapterDirectJumpInput({
        connectionId: " conn ",
        bucket: " bucket ",
        input: " report.txt ",
      }),
    ).toEqual({
      connectionId: "conn",
      bucket: "bucket",
      input: " report.txt ",
    });
  });

  it("rejects malformed request inputs before provider calls", () => {
    expect(() => normalizeAdapterPresignRequest(null)).toThrow(
      "Presign request must be an object.",
    );
    expect(() => normalizeAdapterPreviewRequest(undefined)).toThrow(
      "Preview request must be an object.",
    );
    expect(() =>
      normalizeAdapterListPrefixInput({
        connectionId: "conn",
        bucket: "bucket",
        prefix: "logs/",
        continuationToken: " ",
      }),
    ).toThrow("Continuation token must be a non-empty string.");
    expect(() =>
      normalizeAdapterDirectJumpInput({
        connectionId: "conn",
        bucket: "bucket",
        input: 123,
      }),
    ).toThrow("Path must be a string.");
  });

  it("normalizes remembered bucket regions and multipart copy thresholds", () => {
    expect(normalizeRequiredString(" bucket ", "Bucket")).toBe("bucket");
    expect(normalizeRequiredString(" us-east-1 ", "Region")).toBe("us-east-1");
    expect(() => normalizeRequiredString(" ", "Bucket")).toThrow("Bucket must not be empty.");
    expect(normalizeMultipartCopyThresholdBytes(undefined)).toBe(SINGLE_COPY_LIMIT_BYTES);
    expect(normalizeMultipartCopyThresholdBytes(0)).toBe(SINGLE_COPY_LIMIT_BYTES);
    expect(normalizeMultipartCopyThresholdBytes(12.8)).toBe(12);
    expect(normalizeMultipartCopyThresholdBytes(SINGLE_COPY_LIMIT_BYTES + 1)).toBe(
      SINGLE_COPY_LIMIT_BYTES,
    );
  });
});
