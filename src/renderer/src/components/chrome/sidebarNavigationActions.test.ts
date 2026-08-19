import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, ConnectionId } from "../../../../shared/types.js";
import {
  activeTab,
  appState,
  archiveConnectionId,
  createHarness,
  tabId,
  type UpdateTab,
} from "./sidebarNavigationActionsTestHelpers.js";

describe("sidebarNavigationActions", () => {
  it("keeps the current connection and its complete browser state unchanged", async () => {
    const current = activeTab();
    const harness = createHarness({ activeTab: current });

    await harness.actions.selectConnection(current.connectionId!);

    expect(harness.tabActivationRequests.beginTabActivationRequest).not.toHaveBeenCalled();
    expect(harness.updateTab).not.toHaveBeenCalled();
    expect(harness.invalidateBucketListRequest).not.toHaveBeenCalled();
    expect(harness.loadBuckets).not.toHaveBeenCalled();
    expect(harness.appliedSnapshots).toEqual([]);
    expect(harness.page.status).toBe("Ready.");
    expect(harness.buckets).toEqual([
      { name: "example-backups", status: "verified", manuallyPinned: false },
    ]);
    expect(harness.switchingConnectionId).toBeUndefined();
  });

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
    expect(harness.switchingConnectionId).toBeUndefined();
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
    expect(harness.switchingConnectionId).toBeUndefined();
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
    expect(harness.switchingConnectionId).toBeUndefined();
  });

  it("accepts the selected target when its snapshot arrives before persistence resolves", async () => {
    const harness = createHarness({
      latestActiveTab: () => connectionShell(archiveConnectionId),
    });

    await harness.actions.selectConnection(archiveConnectionId);

    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.loadBuckets).toHaveBeenCalledWith(archiveConnectionId, {
      source: { tabId, connectionId: archiveConnectionId },
    });
    expect(harness.page.status).toBe("Choose a bucket.");
    expect(harness.switchingConnectionId).toBeUndefined();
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
    expect(harness.switchingConnectionId).toBeUndefined();
  });

  it("applies only the latest rapid connection selection regardless of completion order", async () => {
    const first = Promise.withResolvers<ReturnType<typeof appState>>();
    const second = Promise.withResolvers<ReturnType<typeof appState>>();
    const latestConnectionId = "connection-latest" as ConnectionId;
    const updateTab = vi.fn<UpdateTab>((tab) =>
      tab.connectionId === archiveConnectionId ? first.promise : second.promise,
    );
    const harness = createHarness({ updateTab });

    const firstSelection = harness.actions.selectConnection(archiveConnectionId);
    expect(harness.switchingConnectionId).toBe(archiveConnectionId);
    const latestSelection = harness.actions.selectConnection(latestConnectionId);
    expect(harness.switchingConnectionId).toBe(latestConnectionId);

    first.resolve(appState([connectionShell(archiveConnectionId)]));
    await firstSelection;
    expect(harness.appliedSnapshots).toEqual([]);
    expect(harness.loadBuckets).not.toHaveBeenCalled();
    expect(harness.switchingConnectionId).toBe(latestConnectionId);

    second.resolve(appState([connectionShell(latestConnectionId)]));
    await latestSelection;

    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.appliedSnapshots[0]?.state.tabs[0]?.connectionId).toBe(latestConnectionId);
    expect(harness.loadBuckets).toHaveBeenCalledOnce();
    expect(harness.loadBuckets).toHaveBeenCalledWith(latestConnectionId, {
      source: { tabId, connectionId: latestConnectionId },
    });
    expect(harness.switchingConnectionId).toBeUndefined();
  });

  it("keeps the latest connection when it completes before the superseded selection", async () => {
    const first = Promise.withResolvers<ReturnType<typeof appState>>();
    const second = Promise.withResolvers<ReturnType<typeof appState>>();
    const latestConnectionId = "connection-latest" as ConnectionId;
    const updateTab = vi.fn<UpdateTab>((tab) =>
      tab.connectionId === archiveConnectionId ? first.promise : second.promise,
    );
    const harness = createHarness({ updateTab });

    const firstSelection = harness.actions.selectConnection(archiveConnectionId);
    const latestSelection = harness.actions.selectConnection(latestConnectionId);
    second.resolve(appState([connectionShell(latestConnectionId)]));
    await latestSelection;

    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.loadBuckets).toHaveBeenCalledWith(latestConnectionId, {
      source: { tabId, connectionId: latestConnectionId },
    });

    first.resolve(appState([connectionShell(archiveConnectionId)]));
    await firstSelection;

    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.loadBuckets).toHaveBeenCalledOnce();
    expect(harness.switchingConnectionId).toBeUndefined();
  });

  it("ignores a superseded connection failure without replacing the latest status", async () => {
    const first = Promise.withResolvers<ReturnType<typeof appState>>();
    const second = Promise.withResolvers<ReturnType<typeof appState>>();
    const latestConnectionId = "connection-latest" as ConnectionId;
    const updateTab = vi.fn<UpdateTab>((tab) =>
      tab.connectionId === archiveConnectionId ? first.promise : second.promise,
    );
    const harness = createHarness({ updateTab });

    const firstSelection = harness.actions.selectConnection(archiveConnectionId);
    const latestSelection = harness.actions.selectConnection(latestConnectionId);
    first.reject(new Error("Obsolete persistence failure."));
    await firstSelection;

    expect(harness.page.status).toBe("Ready.");
    expect(harness.switchingConnectionId).toBe(latestConnectionId);

    second.resolve(appState([connectionShell(latestConnectionId)]));
    await latestSelection;

    expect(harness.page.status).toBe("Choose a bucket.");
    expect(harness.loadBuckets).toHaveBeenCalledWith(latestConnectionId, {
      source: { tabId, connectionId: latestConnectionId },
    });
    expect(harness.switchingConnectionId).toBeUndefined();
  });
});

function connectionShell(connectionId: ConnectionId): BrowseTabState {
  return activeTab({
    bucket: undefined,
    connectionId,
    filterText: "",
    historyBack: [],
    historyForward: [],
    loaded: false,
    prefix: "",
    selectedKeys: [],
    selectedRowIds: [],
    sort: undefined,
  });
}
