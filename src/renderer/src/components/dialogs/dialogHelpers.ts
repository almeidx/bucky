import type { BucketSummary } from "../../../../shared/types.js";

export { formatKeyValueLines, parseKeyValueLines } from "./keyValueDialogState.js";
export {
  metadataDialogHasChanges,
  metadataDialogHasDuplicateUserMetadata,
  metadataDialogHasInvalidUserMetadata,
  metadataDialogWarnings,
} from "./metadataRewriteValidationState.js";
export { metadataValuesFromDetails, metadataValuesFromDialog } from "./metadataRewriteValues.js";
export { tagDialogWarnings } from "./tagDialogState.js";

export { isValidRowSoftCeiling } from "./rowSoftCeilingState.js";

export function isLocalPinnedBucketRemoval(bucket: BucketSummary): boolean {
  return bucket.manuallyPinned && bucket.status !== "verified";
}

export function normalizeManualBucketName(input: string): string {
  return parseManualBucketInput(input).bucket;
}

export function manualBucketInputError(input: string): string | undefined {
  return parseManualBucketInput(input).error;
}

interface ManualBucketInputResult {
  bucket: string;
  error?: string;
}

function parseManualBucketInput(input: string): ManualBucketInputResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { bucket: "", error: "Enter a bucket name or an s3:// URI." };
  }
  if (startsWithS3UriScheme(trimmed)) {
    const segment = trimmed.slice("s3://".length).split("/")[0] ?? "";
    if (!segment) {
      return { bucket: "", error: "Include a bucket name after s3://." };
    }
    return parseManualBucketSegment(segment);
  }
  if (trimmed.includes("://")) {
    return { bucket: "", error: "Use a bucket name or an s3:// URI." };
  }
  if (trimmed.includes("/")) {
    return {
      bucket: "",
      error: "Use a bucket name without a path, or start an S3 URI with s3://.",
    };
  }
  return parseManualBucketSegment(trimmed);
}

export function directJumpBucketForPath(currentBucket: string, path: string): string {
  const trimmed = path.trim();
  if (!startsWithS3UriScheme(trimmed)) {
    return currentBucket;
  }
  return normalizeManualBucketSegment(trimmed.slice("s3://".length).split("/")[0] ?? "");
}

function startsWithS3UriScheme(value: string): boolean {
  return value.slice(0, "s3://".length).toLowerCase() === "s3://";
}

function normalizeManualBucketSegment(segment: string): string {
  return parseManualBucketSegment(segment).bucket;
}

function parseManualBucketSegment(segment: string): ManualBucketInputResult {
  const trimmed = segment.trim();
  if (!trimmed) {
    return { bucket: "", error: "Enter a bucket name or an s3:// URI." };
  }
  try {
    const decoded = decodeURIComponent(trimmed).trim();
    if (!decoded || !/^[A-Za-z0-9._-]+$/u.test(decoded)) {
      return {
        bucket: "",
        error: "Use one bucket name without spaces or URI punctuation.",
      };
    }
    return { bucket: decoded };
  } catch {
    return { bucket: "", error: "Use valid percent-encoding in the bucket name." };
  }
}
