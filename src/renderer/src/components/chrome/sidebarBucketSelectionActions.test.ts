import { describe, expect, it, vi } from "vitest";
import type { TabId } from "../../../../shared/types.js";
import {
  activeTab,
  appState,
  createHarness,
  type UpdateTab,
} from "./sidebarNavigationActionsTestHelpers.js";

describe("sidebarBucketSelectionActions", () => {
  it("chooses a bucket, clears sidebar state, and refreshes the persisted returned tab", async () => {
    const returnedTab = activeTab({
      bucket: "old-bucket",
      prefix: "returned/",
      filterText: "from-returned-state",
    });
    const harness = createHarness({
      updateTab: vi.fn<UpdateTab>(async () => appState([{ ...returnedTab, bucket: "reports" }])),
    });

    await harness.actions.chooseBucket("reports");

    expect(harness.directJumpRequests.invalidateDirectJumpRequest).toHaveBeenCalledTimes(1);
    expect(harness.pageListRequests.invalidatePageListRequest).toHaveBeenCalledTimes(1);
    expect(harness.loadAllRequests.invalidateLoadAllRequest).toHaveBeenCalledTimes(1);
    expect(harness.invalidateBucketListRequest).not.toHaveBeenCalled();
    expect(harness.updateTab).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: "reports",
        prefix: "",
        selectedKeys: [],
        selectedRowIds: [],
        loaded: false,
      }),
    );
    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.cleanupActions.clearInspectorDetails).toHaveBeenCalledTimes(1);
    expect(harness.closeContextMenus).toHaveBeenCalledTimes(1);
    expect(harness.refreshPrefix).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: "reports",
        prefix: "",
        filterText: "",
        selectedKeys: [],
      }),
    );
    expect(harness.page).toEqual({
      rows: [],
      isTruncated: false,
      loading: true,
      status: "Loading prefix.",
      fullyLoaded: false,
    });
  });

  it("does not choose buckets without an active bucket-selection source", async () => {
    const harness = createHarness({ activeTab: undefined });

    await harness.actions.chooseBucket("reports");

    expect(harness.updateTab).not.toHaveBeenCalled();
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
    expect(harness.directJumpRequests.invalidateDirectJumpRequest).not.toHaveBeenCalled();
  });

  it("records bucket selection update failures", async () => {
    const harness = createHarness({
      updateTab: vi.fn<UpdateTab>(async () => {
        throw new Error("State store unavailable.");
      }),
    });

    await harness.actions.chooseBucket("reports");

    expect(harness.page.status).toBe("Bucket selection failed: State store unavailable.");
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
    expect(harness.appliedSnapshots).toHaveLength(0);
  });

  it("suppresses stale bucket selection responses", async () => {
    const harness = createHarness({
      latestActiveTab: () => activeTab({ bucket: "other-bucket" }),
    });

    await harness.actions.chooseBucket("reports");

    expect(harness.page.status).toBe(
      "Bucket selection changed. Select the bucket again to open it.",
    );
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
    expect(harness.appliedSnapshots).toHaveLength(0);
  });

  it("accepts the selected bucket when its snapshot arrives before persistence resolves", async () => {
    const harness = createHarness({
      latestActiveTab: () => activeTab({ bucket: "reports", prefix: "" }),
    });

    await harness.actions.chooseBucket("reports");

    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.refreshPrefix).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: "reports", prefix: "" }),
    );
    expect(harness.page.status).toBe("Loading prefix.");
  });

  it("suppresses bucket selection responses missing the original source tab", async () => {
    const harness = createHarness({
      updateTab: vi.fn<UpdateTab>(async () => appState([activeTab({ id: "tab-other" as TabId })])),
    });

    await harness.actions.chooseBucket("reports");

    expect(harness.page.status).toBe(
      "Bucket selection changed. Select the bucket again to open it.",
    );
    expect(harness.appliedSnapshots).toHaveLength(0);
    expect(harness.cleanupActions.clearInspectorDetails).not.toHaveBeenCalled();
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
  });
});
