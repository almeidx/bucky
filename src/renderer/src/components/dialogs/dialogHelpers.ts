import type { BucketSummary } from "../../../../shared/types.js";

export {
  formatKeyValueLines,
  metadataDialogHasChanges,
  metadataDialogHasDuplicateUserMetadata,
  metadataDialogHasInvalidUserMetadata,
  metadataDialogWarnings,
  metadataValuesFromDetails,
  metadataValuesFromDialog,
  parseKeyValueLines,
  tagDialogWarnings,
} from "./metadataDialogHelpers.js";

export { isValidRowSoftCeiling } from "./rowSoftCeilingState.js";

export function isLocalPinnedBucketRemoval(bucket: BucketSummary): boolean {
  return bucket.manuallyPinned && bucket.status !== "verified";
}

export function normalizeManualBucketName(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    return "";
  }
  if (startsWithS3UriScheme(trimmed)) {
    return normalizeManualBucketSegment(trimmed.slice("s3://".length).split("/")[0] ?? "");
  }
  return normalizeManualBucketSegment(trimmed.split("/")[0] ?? "");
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
  const trimmed = segment.trim();
  if (!trimmed) {
    return "";
  }
  try {
    const decoded = decodeURIComponent(trimmed).trim();
    return decoded.includes("/") ? "" : decoded;
  } catch {
    return trimmed;
  }
}
