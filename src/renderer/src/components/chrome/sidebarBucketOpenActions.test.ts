import { describe, expect, it, vi } from "vitest";
import type { TabId } from "../../../../shared/types.js";
import {
  activeTab,
  appState,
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
    expect(harness.tabActivationRequests.beginTabActivationRequest).toHaveBeenCalledOnce();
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
    expect(harness.page).toMatchObject({
      loading: true,
      rows: [],
      status: "Loading prefix.",
    });
  });

  it("accepts the new target when its snapshot arrives before persistence resolves", async () => {
    let target: Parameters<UpdateTab>[0] | undefined;
    const harness = createHarness({
      latestActiveTab: () => target,
      updateTab: vi.fn<UpdateTab>(async (nextTab) => {
        target = nextTab;
        return appState([activeTab(), nextTab], nextTab.id);
      }),
    });

    await harness.actions.openBucketInNewTab("logs");

    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.refreshPrefix).toHaveBeenCalledWith(target);
    expect(harness.page.status).toBe("Loading prefix.");
  });

  it("announces persistence before activating the new target", async () => {
    const pending = Promise.withResolvers<Awaited<ReturnType<UpdateTab>>>();
    const harness = createHarness({ updateTab: vi.fn<UpdateTab>(() => pending.promise) });

    const opening = harness.actions.openBucketInNewTab("logs");

    expect(harness.page.status).toBe("Opening s3://logs/ in a new tab.");
    expect(harness.appliedSnapshots).toEqual([]);

    const target = vi.mocked(harness.api.updateTab).mock.calls[0]![0];
    pending.resolve(appState([activeTab(), target], target.id));
    await opening;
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

  it("ignores a superseded new-tab failure without replacing the latest pending status", async () => {
    const first = Promise.withResolvers<Awaited<ReturnType<UpdateTab>>>();
    const second = Promise.withResolvers<Awaited<ReturnType<UpdateTab>>>();
    const updateTab = vi
      .fn<UpdateTab>()
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise);
    const harness = createHarness({ updateTab });

    const obsoleteOpen = harness.actions.openBucketInNewTab("logs");
    const latestOpen = harness.actions.openBucketInNewTab("archive");
    first.reject(new Error("Obsolete persistence failure."));
    await obsoleteOpen;

    expect(harness.page.status).toBe("Opening s3://archive/ in a new tab.");
    expect(harness.appliedSnapshots).toEqual([]);

    const latestTarget = updateTab.mock.calls[1]![0];
    second.resolve(
      appState([activeTab(), updateTab.mock.calls[0]![0], latestTarget], latestTarget.id),
    );
    await latestOpen;

    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.refreshPrefix).toHaveBeenCalledWith(latestTarget);
  });

  it("keeps the latest new-tab target when it resolves before an older open", async () => {
    const first = Promise.withResolvers<Awaited<ReturnType<UpdateTab>>>();
    const second = Promise.withResolvers<Awaited<ReturnType<UpdateTab>>>();
    const updateTab = vi
      .fn<UpdateTab>()
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise);
    const harness = createHarness({ updateTab });

    const obsoleteOpen = harness.actions.openBucketInNewTab("logs");
    const latestOpen = harness.actions.openBucketInNewTab("archive");
    const obsoleteTarget = updateTab.mock.calls[0]![0];
    const latestTarget = updateTab.mock.calls[1]![0];
    second.resolve(appState([activeTab(), obsoleteTarget, latestTarget], latestTarget.id));
    await latestOpen;

    first.resolve(appState([activeTab(), obsoleteTarget], obsoleteTarget.id));
    await obsoleteOpen;

    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.appliedSnapshots[0]?.state.activeTabId).toBe(latestTarget.id);
    expect(harness.refreshPrefix).toHaveBeenCalledOnce();
    expect(harness.refreshPrefix).toHaveBeenCalledWith(latestTarget);
  });
});
