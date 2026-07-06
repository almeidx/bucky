import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState } from "../../../../shared/types.js";
import {
  activeTab,
  connection,
  createHarness,
  rendererSnapshot,
  source,
  type RemoveConnection,
  type UpdateActiveTab,
} from "./connectionRemovalActionRunnerTestHelpers.js";
import {
  STALE_CONNECTION_REMOVAL_CLEANUP_STATUS,
  clearedConnectionSelectionPatch,
} from "./connectionRemovalState.js";

describe("connectionRemovalActiveCleanupActionRunner", () => {
  it("clears active tab state when removing the last active connection", async () => {
    const next = rendererSnapshot([]);
    const harness = createHarness({
      api: { removeConnection: vi.fn<RemoveConnection>(async () => next) },
    });

    await harness.actions.confirmRemoveConnection();

    expect(harness.updateActiveTab).toHaveBeenCalledWith(clearedConnectionSelectionPatch(), {
      source,
    });
    expect(harness.invalidateBucketListRequest).toHaveBeenCalledTimes(1);
    expect(harness.clearBrowserSelection).toHaveBeenCalledTimes(1);
    expect(harness.buckets).toEqual([]);
    expect(harness.page).toEqual({
      rows: [],
      isTruncated: false,
      loading: false,
      status: "Choose a connection.",
      fullyLoaded: false,
    });
  });

  it("does not clear local state when persisted active-tab cleanup reports stale", async () => {
    const harness = createHarness({
      api: { removeConnection: vi.fn<RemoveConnection>(async () => rendererSnapshot([])) },
      updateActiveTab: vi.fn<UpdateActiveTab>(async () => false),
    });

    await harness.actions.confirmRemoveConnection();

    expect(harness.updateActiveTab).toHaveBeenCalledOnce();
    expect(harness.invalidateBucketListRequest).not.toHaveBeenCalled();
    expect(harness.clearBrowserSelection).not.toHaveBeenCalled();
    expect(harness.page.status).toBe("Ready.");
  });

  it("applies local cleanup when active cleanup persistence fails", async () => {
    const currentSnapshot = rendererSnapshot([connection()]);
    const harness = createHarness({
      api: { removeConnection: vi.fn<RemoveConnection>(async () => rendererSnapshot([])) },
      snapshot: currentSnapshot,
      updateActiveTab: vi.fn<UpdateActiveTab>(async () => {
        throw new Error("State store unavailable.");
      }),
    });

    await harness.actions.confirmRemoveConnection();

    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.appliedSnapshots[0]?.state.tabs[0]).toMatchObject({
      connectionId: undefined,
      bucket: undefined,
      prefix: "",
      selectedKeys: [],
    });
    expect(harness.invalidateBucketListRequest).toHaveBeenCalledTimes(1);
    expect(harness.clearBrowserSelection).toHaveBeenCalledTimes(1);
    expect(harness.buckets).toEqual([]);
    expect(harness.page.status).toBe("Connection removal cleanup failed: State store unavailable.");
  });

  it("suppresses local cleanup failure state after active tab changes", async () => {
    const latestActiveTab = vi
      .fn<() => BrowseTabState | undefined>()
      .mockReturnValueOnce(activeTab())
      .mockReturnValue(activeTab({ prefix: "archive/" }));
    const harness = createHarness({
      api: { removeConnection: vi.fn<RemoveConnection>(async () => rendererSnapshot([])) },
      latestActiveTab,
      updateActiveTab: vi.fn<UpdateActiveTab>(async () => {
        throw new Error("State store unavailable.");
      }),
    });

    await harness.actions.confirmRemoveConnection();

    expect(harness.appliedSnapshots).toEqual([]);
    expect(harness.invalidateBucketListRequest).not.toHaveBeenCalled();
    expect(harness.clearBrowserSelection).not.toHaveBeenCalled();
    expect(harness.page.status).toBe(STALE_CONNECTION_REMOVAL_CLEANUP_STATUS);
  });
});
