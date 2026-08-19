import { describe, expect, it } from "vitest";
import type { BucketSummary, NormalizedError } from "../../../../shared/types.js";
import {
  bucketDiscoveryFailedNotice,
  bucketDiscoveryFailureBuckets,
  bucketListWithVisibleBucket,
  bucketStatusBuckets,
  loadingBucketListNotice,
  visibleBucketDiscoveryFailedNotice,
} from "./bucketListState.js";

const normalizedError: NormalizedError = {
  category: "access-denied",
  hint: "Manually pin buckets when ListBuckets is unavailable.",
  message: "Bucket discovery was denied.",
  title: "Access denied",
};

describe("bucketListState", () => {
  it("builds loading and discovery failure notices", () => {
    expect(loadingBucketListNotice()).toEqual({
      kind: "loading",
      message: "Loading buckets.",
    });
    expect(loadingBucketListNotice(true)).toEqual({
      kind: "loading",
      message: "Refreshing buckets.",
      refreshing: true,
    });
    expect(bucketDiscoveryFailedNotice(normalizedError)).toEqual({
      kind: "error",
      message: "Bucket discovery was denied.",
      recovery: "Manually pin buckets when ListBuckets is unavailable.",
      title: "Bucket discovery failed",
    });
    expect(bucketDiscoveryFailedNotice(new Error("ListBuckets is disabled."), true)).toEqual({
      kind: "error",
      message: "ListBuckets is disabled.",
      title: "Bucket refresh failed",
    });
    expect(bucketDiscoveryFailedNotice("bridge closed unexpectedly")).toEqual({
      kind: "error",
      message: "Bucket discovery failed.",
      title: "Bucket discovery failed",
    });
  });

  it("keeps or clears buckets after discovery failures based on refresh mode", () => {
    const buckets = [bucket("example-backups")];

    expect(bucketDiscoveryFailureBuckets(buckets)).toEqual([]);
    expect(bucketDiscoveryFailureBuckets(buckets, false)).toEqual([]);
    expect(bucketDiscoveryFailureBuckets(buckets, true)).toBe(buckets);
  });

  it("builds visible-bucket fallback lists and optional notices", () => {
    expect(bucketListWithVisibleBucket([], "example-backups", "unverified")).toEqual([
      {
        manuallyPinned: true,
        name: "example-backups",
        status: "unverified",
      },
    ]);
    expect(
      bucketListWithVisibleBucket([bucket("example-backups")], "example-backups", "error"),
    ).toEqual([
      {
        manuallyPinned: false,
        name: "example-backups",
        status: "verified",
      },
    ]);

    expect(visibleBucketDiscoveryFailedNotice(normalizedError)).toBeUndefined();
    expect(visibleBucketDiscoveryFailedNotice(normalizedError, true)).toEqual({
      kind: "error",
      message: "Bucket discovery was denied.",
      recovery: "Manually pin buckets when ListBuckets is unavailable.",
      title: "Bucket discovery failed",
    });
  });

  it("adds and updates visible bucket status entries", () => {
    expect(bucketStatusBuckets([], "example-backups", "verified")).toEqual([
      {
        error: undefined,
        manuallyPinned: true,
        name: "example-backups",
        status: "verified",
      },
    ]);
    expect(
      bucketStatusBuckets([bucket("example-backups")], "example-backups", "error", normalizedError),
    ).toEqual([
      {
        error: normalizedError,
        manuallyPinned: false,
        name: "example-backups",
        status: "error",
      },
    ]);
    expect(
      bucketStatusBuckets(
        [bucket("example-backups", { error: normalizedError, status: "error" })],
        "example-backups",
        "verified",
      ),
    ).toEqual([
      {
        error: undefined,
        manuallyPinned: false,
        name: "example-backups",
        status: "verified",
      },
    ]);
  });
});

function bucket(name: string, overrides: Partial<BucketSummary> = {}): BucketSummary {
  return {
    manuallyPinned: false,
    name,
    status: "verified",
    ...overrides,
  };
}
