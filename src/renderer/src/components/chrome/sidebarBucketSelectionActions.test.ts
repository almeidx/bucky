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
    expect(harness.tabActivationRequests.beginTabActivationRequest).toHaveBeenCalledTimes(1);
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
    expect(harness.openingBucket).toBeUndefined();
  });

  it("does not choose buckets without an active bucket-selection source", async () => {
    const harness = createHarness({ activeTab: undefined });

    await harness.actions.chooseBucket("reports");

    expect(harness.updateTab).not.toHaveBeenCalled();
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
    expect(harness.directJumpRequests.invalidateDirectJumpRequest).not.toHaveBeenCalled();
    expect(harness.tabActivationRequests.beginTabActivationRequest).not.toHaveBeenCalled();
  });

  it("records bucket selection update failures", async () => {
    const harness = createHarness({
      updateTab: vi.fn<UpdateTab>(async () => {
        throw new Error("State store unavailable.");
      }),
    });

    await harness.actions.chooseBucket("reports");

    expect(harness.page.status).toBe(
      "Bucket selection failed: State store unavailable. Select the bucket again to retry.",
    );
    expect(harness.page.loading).toBe(false);
    expect(harness.openingBucket).toBeUndefined();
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
    expect(harness.openingBucket).toBeUndefined();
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

  it("applies only the latest rapid bucket selection regardless of completion order", async () => {
    const first = Promise.withResolvers<ReturnType<typeof appState>>();
    const second = Promise.withResolvers<ReturnType<typeof appState>>();
    const updateTab = vi.fn<UpdateTab>((tab) =>
      tab.bucket === "reports" ? first.promise : second.promise,
    );
    const harness = createHarness({ updateTab });

    const firstSelection = harness.actions.chooseBucket("reports");
    expect(harness.openingBucket?.bucket).toBe("reports");
    expect(harness.page).toMatchObject({ loading: true, status: "Opening bucket." });
    const latestSelection = harness.actions.chooseBucket("logs");
    expect(harness.openingBucket?.bucket).toBe("logs");

    first.resolve(appState([activeTab({ bucket: "reports", prefix: "" })]));
    await firstSelection;
    expect(harness.appliedSnapshots).toEqual([]);
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
    expect(harness.openingBucket?.bucket).toBe("logs");

    second.resolve(appState([activeTab({ bucket: "logs", prefix: "" })]));
    await latestSelection;

    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.appliedSnapshots[0]?.state.tabs[0]?.bucket).toBe("logs");
    expect(harness.refreshPrefix).toHaveBeenCalledOnce();
    expect(harness.refreshPrefix).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: "logs", prefix: "" }),
    );
    expect(harness.openingBucket).toBeUndefined();
  });

  it("keeps the latest bucket when it completes before the superseded selection", async () => {
    const first = Promise.withResolvers<ReturnType<typeof appState>>();
    const second = Promise.withResolvers<ReturnType<typeof appState>>();
    const updateTab = vi.fn<UpdateTab>((tab) =>
      tab.bucket === "reports" ? first.promise : second.promise,
    );
    const harness = createHarness({ updateTab });

    const firstSelection = harness.actions.chooseBucket("reports");
    const latestSelection = harness.actions.chooseBucket("logs");
    second.resolve(appState([activeTab({ bucket: "logs", prefix: "" })]));
    await latestSelection;

    first.resolve(appState([activeTab({ bucket: "reports", prefix: "" })]));
    await firstSelection;

    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.appliedSnapshots[0]?.state.tabs[0]?.bucket).toBe("logs");
    expect(harness.refreshPrefix).toHaveBeenCalledOnce();
    expect(harness.openingBucket).toBeUndefined();
  });

  it("ignores a superseded bucket failure without replacing the latest status", async () => {
    const first = Promise.withResolvers<ReturnType<typeof appState>>();
    const second = Promise.withResolvers<ReturnType<typeof appState>>();
    const updateTab = vi.fn<UpdateTab>((tab) =>
      tab.bucket === "reports" ? first.promise : second.promise,
    );
    const harness = createHarness({ updateTab });

    const firstSelection = harness.actions.chooseBucket("reports");
    const latestSelection = harness.actions.chooseBucket("logs");
    first.reject(new Error("Obsolete persistence failure."));
    await firstSelection;

    expect(harness.page.status).toBe("Opening bucket.");
    expect(harness.openingBucket?.bucket).toBe("logs");

    second.resolve(appState([activeTab({ bucket: "logs", prefix: "" })]));
    await latestSelection;

    expect(harness.page.status).toBe("Loading prefix.");
    expect(harness.openingBucket).toBeUndefined();
  });

  it("clears its exact pending target after an external activation supersedes persistence", async () => {
    const persistence = Promise.withResolvers<ReturnType<typeof appState>>();
    const harness = createHarness({ updateTab: vi.fn<UpdateTab>(() => persistence.promise) });

    const selection = harness.actions.chooseBucket("reports");
    expect(harness.openingBucket?.bucket).toBe("reports");
    harness.tabActivationRequests.beginTabActivationRequest();

    persistence.resolve(appState([activeTab({ bucket: "reports", prefix: "" })]));
    await selection;

    expect(harness.openingBucket).toBeUndefined();
    expect(harness.appliedSnapshots).toEqual([]);
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
  });
});
