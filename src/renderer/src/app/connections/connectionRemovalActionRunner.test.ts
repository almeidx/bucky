import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { ConnectionRemovalActionRunnerOptions } from "./useConnectionRemovalActions.js";
import {
  type RemoveConnection,
  type UpdateActiveTab,
  createHarness,
} from "./connectionRemovalActionRunnerHarness.js";
import {
  activeTab,
  connection,
  connectionId,
  fallbackConnectionId,
  removalDialog,
  rendererSnapshot,
  source,
} from "./connectionRemovalActionRunnerTestFixtures.js";
import { clearedConnectionSelectionPatch } from "./connectionRemovalActiveCleanupActions.js";
import { STALE_CONNECTION_REMOVAL_CLEANUP_STATUS } from "./connectionRemovalStatusState.js";

type SelectConnection = ConnectionRemovalActionRunnerOptions["selectConnection"];

describe("connectionRemovalActionRunner", () => {
  it("ignores non-removal dialogs", async () => {
    const harness = createHarness({ dialog: { kind: "none" } });

    await harness.actions.confirmRemoveConnection();

    expect(harness.api.removeConnection).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("leaves current context when removing an inactive or stale connection", async () => {
    const next = rendererSnapshot([connection(fallbackConnectionId)], activeTab({ prefix: "" }));
    const harness = createHarness({
      api: { removeConnection: vi.fn<RemoveConnection>(async () => next) },
      latestActiveTab: () => activeTab({ prefix: "archive/" }),
    });

    await harness.actions.confirmRemoveConnection();

    expect(harness.api.removeConnection).toHaveBeenCalledWith(connectionId);
    expect(harness.appliedConfigSnapshots).toEqual([next]);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.selectConnection).not.toHaveBeenCalled();
    expect(harness.updateActiveTab).not.toHaveBeenCalled();
  });

  it("selects fallback connections after removing the active connection", async () => {
    const next = rendererSnapshot([connection(fallbackConnectionId)]);
    const harness = createHarness({
      api: { removeConnection: vi.fn<RemoveConnection>(async () => next) },
    });

    await harness.actions.confirmRemoveConnection();

    expect(harness.appliedConfigSnapshots).toEqual([next]);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.selectConnection).toHaveBeenCalledWith(fallbackConnectionId);
    expect(harness.updateActiveTab).not.toHaveBeenCalled();
  });

  it("records fallback selection failures after closing successful removals", async () => {
    const next = rendererSnapshot([connection(fallbackConnectionId)]);
    const harness = createHarness({
      api: { removeConnection: vi.fn<RemoveConnection>(async () => next) },
      selectConnection: vi.fn<SelectConnection>(async () => {
        throw new Error("Fallback selection failed.");
      }),
    });

    await harness.actions.confirmRemoveConnection();

    expect(harness.appliedConfigSnapshots).toEqual([next]);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.selectConnection).toHaveBeenCalledWith(fallbackConnectionId);
    expect(harness.page.status).toBe("Connection removal failed: Fallback selection failed.");
  });

  it("records removal failures without closing the confirmation dialog", async () => {
    const dialog = removalDialog();
    const harness = createHarness({
      api: {
        removeConnection: vi.fn<RemoveConnection>(async () => {
          throw new Error("Secret deletion failed.");
        }),
      },
      dialog,
    });

    await harness.actions.confirmRemoveConnection();

    expect(harness.dialog).toEqual({
      ...dialog,
      error: "Connection removal failed: Secret deletion failed.",
    });
    expect(harness.appliedConfigSnapshots).toEqual([]);
    expect(harness.page.status).toBe("Connection removal failed: Secret deletion failed.");
  });
});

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
    // The tab moves while `updateActiveTab` is in flight, which is when the
    // source captured at the start of the cleanup can go stale.
    let moved = false;
    const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(() =>
      moved ? activeTab({ prefix: "archive/" }) : activeTab(),
    );
    const harness = createHarness({
      api: { removeConnection: vi.fn<RemoveConnection>(async () => rendererSnapshot([])) },
      latestActiveTab,
      updateActiveTab: vi.fn<UpdateActiveTab>(async () => {
        moved = true;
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
