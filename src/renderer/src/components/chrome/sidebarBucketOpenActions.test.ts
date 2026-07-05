import { describe, expect, it, vi } from "vitest";
import type { TabId } from "../../../../shared/types.js";
import {
  activeTab,
  connectionId,
  createHarness,
  type UpdateTab,
} from "./sidebarBucketOpenActionsTestHelpers.js";
import { STALE_TAB_ACTIVATION_STATUS } from "./tabLifecycleActionTypes.js";

describe("sidebarBucketOpenActions", () => {
  it("opens buckets in new tabs, applies returned state, clears sidebar state, and refreshes", async () => {
    const harness = createHarness();

    await harness.actions.openBucketInNewTab("logs");

    expect(harness.directJumpRequests.invalidateDirectJumpRequest).toHaveBeenCalledOnce();
    expect(harness.pageListRequests.invalidatePageListRequest).toHaveBeenCalledOnce();
    expect(harness.loadAllRequests.invalidateLoadAllRequest).toHaveBeenCalledOnce();
    expect(harness.api.updateTab).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId,
        bucket: "logs",
        prefix: "",
        filterText: "",
        selectedKeys: [],
        selectedRowIds: [],
        loaded: false,
      }),
    );
    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.appliedSnapshots[0]?.state.activeTabId).toBe(
      harness.refreshPrefix.mock.calls[0]?.[0].id,
    );
    expect(harness.clearSidebarNavigationState).toHaveBeenCalledOnce();
    expect(harness.refreshPrefix).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: "logs", prefix: "" }),
    );
  });

  it("ignores new-tab opens without an active connection source", async () => {
    const harness = createHarness({ activeTab: undefined });

    await harness.actions.openBucketInNewTab("logs");

    expect(harness.api.updateTab).not.toHaveBeenCalled();
    expect(harness.directJumpRequests.invalidateDirectJumpRequest).not.toHaveBeenCalled();
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
  });

  it("records new-tab update failures", async () => {
    const harness = createHarness({
      updateTab: vi.fn<UpdateTab>(async () => {
        throw new Error("State store unavailable.");
      }),
    });

    await harness.actions.openBucketInNewTab("logs");

    expect(harness.page.status).toBe("Open bucket in new tab failed: State store unavailable.");
    expect(harness.appliedSnapshots).toEqual([]);
    expect(harness.clearSidebarNavigationState).not.toHaveBeenCalled();
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
  });

  it("suppresses stale new-tab activations", async () => {
    const harness = createHarness({
      latestActiveTab: () => activeTab({ id: "tab-other" as TabId }),
    });

    await harness.actions.openBucketInNewTab("logs");

    expect(harness.page).toMatchObject({
      loading: false,
      status: STALE_TAB_ACTIVATION_STATUS,
    });
    expect(harness.appliedSnapshots).toEqual([]);
    expect(harness.clearSidebarNavigationState).not.toHaveBeenCalled();
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
  });
});
