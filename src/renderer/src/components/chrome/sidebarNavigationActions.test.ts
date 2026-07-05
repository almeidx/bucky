import { describe, expect, it, vi } from "vitest";
import {
  activeTab,
  appState,
  archiveConnectionId,
  createHarness,
  tabId,
  type UpdateTab,
} from "./sidebarNavigationActionsTestHelpers.js";

describe("sidebarNavigationActions", () => {
  it("selects a connection, clears sidebar state, and loads its buckets", async () => {
    const harness = createHarness();

    await harness.actions.selectConnection(archiveConnectionId);

    expect(harness.directJumpRequests.invalidateDirectJumpRequest).toHaveBeenCalledTimes(1);
    expect(harness.pageListRequests.invalidatePageListRequest).toHaveBeenCalledTimes(1);
    expect(harness.loadAllRequests.invalidateLoadAllRequest).toHaveBeenCalledTimes(1);
    expect(harness.invalidateBucketListRequest).toHaveBeenCalledTimes(1);
    expect(harness.updateTab).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId: archiveConnectionId,
        bucket: undefined,
        prefix: "",
        selectedKeys: [],
        selectedRowIds: [],
        loaded: false,
      }),
    );
    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.cleanupActions.clearInspectorDetails).toHaveBeenCalledTimes(1);
    expect(harness.preview).toBeUndefined();
    expect(harness.selectedIndexAnchor).toBeUndefined();
    expect(harness.focusedRowId).toBeUndefined();
    expect(harness.closeContextMenus).toHaveBeenCalledTimes(1);
    expect(harness.buckets).toEqual([]);
    expect(harness.page.status).toBe("Choose a bucket.");
    expect(harness.loadBuckets).toHaveBeenCalledWith(archiveConnectionId, {
      source: { tabId, connectionId: archiveConnectionId },
    });
  });

  it("records connection switch update failures", async () => {
    const harness = createHarness({
      updateTab: vi.fn<UpdateTab>(async () => {
        throw new Error("State store unavailable.");
      }),
    });

    await harness.actions.selectConnection(archiveConnectionId);

    expect(harness.page.status).toBe("Connection switch failed: State store unavailable.");
    expect(harness.loadBuckets).not.toHaveBeenCalled();
    expect(harness.appliedSnapshots).toHaveLength(0);
  });

  it("suppresses stale connection selection responses", async () => {
    const harness = createHarness({
      latestActiveTab: () => activeTab({ prefix: "other/" }),
    });

    await harness.actions.selectConnection(archiveConnectionId);

    expect(harness.page.status).toBe(
      "Connection selection changed. Select the connection again to open it.",
    );
    expect(harness.loadBuckets).not.toHaveBeenCalled();
    expect(harness.appliedSnapshots).toHaveLength(0);
  });

  it("suppresses connection selection responses missing the selected target", async () => {
    const harness = createHarness({
      updateTab: vi.fn<UpdateTab>(async () => appState([activeTab()])),
    });

    await harness.actions.selectConnection(archiveConnectionId);

    expect(harness.page.status).toBe(
      "Connection selection changed. Select the connection again to open it.",
    );
    expect(harness.appliedSnapshots).toHaveLength(0);
    expect(harness.cleanupActions.clearInspectorDetails).not.toHaveBeenCalled();
    expect(harness.buckets).toEqual([
      { name: "example-backups", status: "verified", manuallyPinned: false },
    ]);
    expect(harness.loadBuckets).not.toHaveBeenCalled();
  });
});
