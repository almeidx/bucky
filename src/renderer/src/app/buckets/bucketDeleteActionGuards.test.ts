import { describe, expect, it, vi } from "vitest";
import type { TabId } from "../../../../shared/types.js";
import {
  bucket,
  type BucketDeleteApi,
  createHarness,
  deleteDialog,
  snapshot,
  tab,
} from "./bucketDeleteActionsTestHelpers.js";

describe("bucketDeleteActionGuards", () => {
  it("closes stale confirmations without invoking provider calls", async () => {
    const harness = createHarness({
      activeTab: tab({ id: "other-tab" as TabId }),
      dialog: deleteDialog(),
    });

    await harness.actions.confirmDeleteBucket();

    expect(harness.api.deleteBucket).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(
      "Bucket context changed. Open the bucket menu again to continue.",
    );
  });

  it("keeps active provider failures retryable", async () => {
    const harness = createHarness({
      api: {
        deleteBucket: vi.fn<BucketDeleteApi["deleteBucket"]>(async () => {
          throw new Error("Bucket is not empty.");
        }),
      },
      dialog: deleteDialog(),
    });

    await harness.actions.confirmDeleteBucket();

    expect(harness.dialog).toEqual({
      ...deleteDialog(),
      error:
        "Delete bucket failed: Bucket is not empty. Remove all objects, object versions, and delete markers, then retry.",
    });
    expect(harness.page.status).toBe("Loaded configs.");
  });

  it("reports active tab cleanup failures after deleting the bucket", async () => {
    const harness = createHarness({
      api: {
        updateTab: vi.fn<BucketDeleteApi["updateTab"]>(async () => {
          throw new Error("State store unavailable.");
        }),
      },
      dialog: deleteDialog(),
    });

    await harness.actions.confirmDeleteBucket();

    expect(harness.api.deleteBucket).toHaveBeenCalledOnce();
    expect(harness.page.status).toContain("local cleanup is incomplete");
    expect(harness.page.status).toContain("The remote deletion succeeded");
    expect(harness.clearInspectorDetails).toHaveBeenCalledOnce();
  });

  it("reports active tab cleanup failures after removing an active pinned bucket", async () => {
    const pinnedTab = tab({ bucket: "missing-archive", loaded: false });
    const pinnedSnapshot = snapshot(["example-backups", "missing-archive"]);
    const harness = createHarness({
      activeTab: pinnedTab,
      api: {
        updateTab: vi.fn<BucketDeleteApi["updateTab"]>(async () => {
          throw new Error("State store unavailable.");
        }),
      },
      dialog: deleteDialog({
        bucket: bucket({ name: "missing-archive", status: "error", manuallyPinned: true }),
        typed: "missing-archive",
      }),
      snapshot: {
        ...pinnedSnapshot,
        state: { ...pinnedSnapshot.state, tabs: [pinnedTab] },
      },
    });

    await harness.actions.confirmDeleteBucket();

    expect(harness.api.deleteBucket).not.toHaveBeenCalled();
    expect(harness.api.updateConnection).toHaveBeenCalledOnce();
    expect(harness.page.status).toContain("local cleanup is incomplete");
    expect(harness.page.status).toContain("Reopen or repoint the affected saved tabs.");
    expect(harness.clearInspectorDetails).toHaveBeenCalledOnce();
  });
});
