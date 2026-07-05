import { describe, expect, it } from "vitest";
import {
  STALE_DELETE_BUCKET_STATUS,
  activeBucketClearFailureStatus,
  deleteBucketFailureStatus,
  deletedBucketStatus,
} from "./bucketDeleteState.js";

describe("bucket delete status state", () => {
  it("builds user-facing bucket delete statuses", () => {
    expect(STALE_DELETE_BUCKET_STATUS).toBe(
      "Bucket context changed. Open the bucket menu again to continue.",
    );
    expect(deleteBucketFailureStatus(false, "Bucket is not empty.")).toBe(
      "Delete bucket failed: Bucket is not empty.",
    );
    expect(deleteBucketFailureStatus(true, "Config store unavailable.")).toBe(
      "Remove pinned bucket failed: Config store unavailable.",
    );
    expect(activeBucketClearFailureStatus(false, "State store unavailable.")).toBe(
      "Bucket deleted, but clearing the active tab failed: State store unavailable.",
    );
    expect(activeBucketClearFailureStatus(true, "State store unavailable.")).toBe(
      "Removed pinned bucket, but clearing the active tab failed: State store unavailable.",
    );
    expect(deletedBucketStatus(false, "example-backups")).toBe("Deleted bucket example-backups.");
    expect(deletedBucketStatus(true, "missing-archive")).toBe(
      "Removed pinned bucket missing-archive.",
    );
  });
});
