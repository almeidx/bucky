import { describe, expect, it, vi } from "vitest";
import {
  bucket,
  connectionId,
  createHarness,
  type ListBuckets,
} from "./bucketListLoadActionsTestHelpers.js";

describe("bucketListLoadActions visible bucket", () => {
  it("loads bucket lists with a guaranteed visible bucket", async () => {
    const harness = createHarness({
      listBuckets: vi.fn<ListBuckets>(async () => [bucket("example-backups")]),
    });

    await harness.actions.loadBucketsWithVisibleBucket(connectionId, "manual-bucket", "unverified");

    expect(harness.buckets).toEqual([
      bucket("example-backups"),
      {
        name: "manual-bucket",
        status: "unverified",
        manuallyPinned: true,
      },
    ]);
    expect(harness.notice).toBeUndefined();
  });

  it("falls back to the visible bucket when visible-bucket discovery fails", async () => {
    const harness = createHarness({
      buckets: [bucket("existing")],
      listBuckets: vi.fn<ListBuckets>(async () => {
        throw new Error("Bucket discovery denied.");
      }),
    });

    await harness.actions.loadBucketsWithVisibleBucket(connectionId, "manual-bucket", "error", {
      showErrorNotice: true,
    });

    expect(harness.buckets).toEqual([
      bucket("existing"),
      {
        name: "manual-bucket",
        status: "error",
        manuallyPinned: true,
      },
    ]);
    expect(harness.notice).toEqual({
      kind: "error",
      message: "Bucket discovery denied.",
      title: "Bucket discovery failed",
    });
  });
});
