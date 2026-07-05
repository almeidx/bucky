import { describe, expect, it, vi } from "vitest";
import {
  bucket,
  type BucketDeleteApi,
  connectionId,
  createHarness,
  deleteDialog,
  snapshot,
} from "./bucketDeleteActionsTestHelpers.js";

describe("bucketDeletePinnedActions", () => {
  it("removes missing pinned buckets from connection config instead of provider delete", async () => {
    const nextSnapshot = snapshot(["example-backups"]);
    const harness = createHarness({
      api: {
        updateConnection: vi.fn<BucketDeleteApi["updateConnection"]>(async () => nextSnapshot),
      },
      dialog: deleteDialog({
        bucket: bucket({ name: "missing-archive", status: "error", manuallyPinned: true }),
        typed: "missing-archive",
      }),
      snapshot: snapshot(["example-backups", "missing-archive"]),
    });

    await harness.actions.confirmDeleteBucket();

    expect(harness.api.deleteBucket).not.toHaveBeenCalled();
    expect(harness.api.updateConnection).toHaveBeenCalledWith({
      id: connectionId,
      pinnedBuckets: ["example-backups"],
    });
    expect(harness.applyConfigSnapshot).toHaveBeenCalledWith(nextSnapshot);
    expect(harness.page.status).toBe("Removed pinned bucket missing-archive.");
  });
});
