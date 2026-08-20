/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { MouseEvent } from "react";
import type { TabId } from "../../../../shared/types.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { createHarness, type UpdateTab } from "./sidebarBucketOpenActionsHarness.js";
import {
  activeTab,
  appState,
  bucket,
  connectionId,
  tabId,
} from "./sidebarBucketOpenActionsTestFixtures.js";
import type { SidebarBucketOpenActions } from "./sidebarBucketOpenActionTypes.js";
import { createSidebarBucketOpenEventActions } from "./useSidebarBucketOpenActions.js";
import { bucketNewTabForSource } from "./sidebarBucketNewTabActions.js";
import {
  bucketNewTabFailedObjectPage,
  openingBucketNewTabObjectPage,
  staleBucketNewTabObjectPage,
} from "./sidebarBucketNewTabActions.js";
import { bucketContextMenuPosition } from "./sidebarBucketOpenPointerState.js";
import { STALE_TAB_ACTIVATION_STATUS } from "./tabLifecycleActionTypes.js";

interface EventHarness {
  button: number;
  clientX: number;
  clientY: number;
  currentTarget: HTMLElement;
  preventDefault: ReturnType<typeof vi.fn<() => void>>;
  stopPropagation: ReturnType<typeof vi.fn<() => void>>;
}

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
    let current = activeTab();
    const harness = createHarness({
      latestActiveTab: () => current,
      updateTab: vi.fn<UpdateTab>(async (nextTab) => {
        target = nextTab;
        current = nextTab;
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
    // The source is captured from the active tab when the open runs, so the tab
    // has to move while `updateTab` is in flight for the activation to go stale.
    let current = activeTab();
    const harness = createHarness({
      latestActiveTab: () => current,
      updateTab: vi.fn<UpdateTab>(async (nextTab) => {
        current = activeTab({ id: "tab-other" as TabId });
        return appState([activeTab(), nextTab], nextTab.id);
      }),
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

  it("builds new bucket tabs for the active connection source", () => {
    const nextTab = bucketNewTabForSource(newTabSource(), "logs");

    expect(nextTab).toMatchObject({
      connectionId,
      bucket: "logs",
      prefix: "",
      filterText: "",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack: [],
      historyForward: [],
    });
    expect(nextTab.id).not.toBe(tabId);
    expect(bucketNewTabForSource(newTabSource(), "logs").id).not.toBe(nextTab.id);
  });

  it("preserves the current object page while restating new-tab progress", () => {
    const current = loadedObjectPage();

    expect(openingBucketNewTabObjectPage(current, "logs")).toEqual({
      ...current,
      status: "Opening s3://logs/ in a new tab.",
    });
    expect(bucketNewTabFailedObjectPage(current, new Error("State store unavailable."))).toEqual({
      ...current,
      status: "Open bucket in new tab failed: State store unavailable.",
    });
    expect(staleBucketNewTabObjectPage(current)).toEqual({
      ...current,
      loading: false,
      status: "Tab activation changed. Select the tab again to load it.",
    });
  });

  it("builds bucket context menus only for active connection sources", () => {
    const harness = createHarness();
    const noSource = createHarness({ activeTab: undefined });

    harness.actions.openBucketContextMenu(bucket("logs"), { clientX: 120, clientY: 260 });
    noSource.actions.openBucketContextMenu(bucket("logs"), { clientX: 120, clientY: 260 });

    expect(harness.showBucketContextMenu).toHaveBeenCalledWith({
      x: 120,
      y: 260,
      bucket: bucket("logs"),
      source: { tabId, connectionId },
      triggerId: "logs",
    });
    expect(noSource.showBucketContextMenu).not.toHaveBeenCalled();
  });

  it("falls back to inset coordinates for zero-coordinate bucket context menus", () => {
    expect(bucketContextMenuPosition({ clientX: 0, clientY: 0 })).toEqual({ x: 24, y: 24 });
  });

  it("starts new-tab opens from middle-clicks only", () => {
    const harness = createHarness();

    expect(harness.actions.openBucketFromAuxClick("logs", { button: 0 })).toBe(false);
    expect(harness.actions.openBucketFromAuxClick("logs", { button: 2 })).toBe(false);
    expect(harness.actions.openBucketFromAuxClick("logs", { button: 1 })).toBe(true);

    expect(harness.api.updateTab).toHaveBeenCalledOnce();
  });

  it("always suppresses context-menu events before opening bucket menus", () => {
    const actions = createActionHarness();
    const event = eventHarness({ button: 0, clientX: 120, clientY: 260 });
    const focus = vi.spyOn(event.currentTarget, "focus");
    const eventActions = createSidebarBucketOpenEventActions(actions);

    eventActions.openBucketContextMenu(bucket("logs"), event as unknown as MouseEvent);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(actions.openBucketContextMenu).toHaveBeenCalledWith(bucket("logs"), event);
  });

  it("suppresses aux-click events only when the lower-level action handles them", () => {
    const actions = createActionHarness();
    const unhandled = eventHarness({ button: 0 });
    const handled = eventHarness({ button: 1 });
    vi.mocked(actions.openBucketFromAuxClick).mockReturnValueOnce(false).mockReturnValueOnce(true);
    const eventActions = createSidebarBucketOpenEventActions(actions);

    eventActions.openBucketFromAuxClick("logs", unhandled as unknown as MouseEvent);
    eventActions.openBucketFromAuxClick("logs", handled as unknown as MouseEvent);

    expect(unhandled.preventDefault).not.toHaveBeenCalled();
    expect(unhandled.stopPropagation).not.toHaveBeenCalled();
    expect(handled.preventDefault).toHaveBeenCalledOnce();
    expect(handled.stopPropagation).toHaveBeenCalledOnce();
    expect(actions.openBucketFromAuxClick).toHaveBeenNthCalledWith(1, "logs", unhandled);
    expect(actions.openBucketFromAuxClick).toHaveBeenNthCalledWith(2, "logs", handled);
  });
});

function newTabSource(): ConnectionDialogSource {
  return { tabId, connectionId };
}

function loadedObjectPage(): ObjectPageState {
  return {
    rows: [
      {
        id: "object:logs/manifest.json",
        type: "object",
        key: "logs/manifest.json",
        displayName: "manifest.json",
      },
    ],
    isTruncated: false,
    loading: true,
    status: "Loading...",
    fullyLoaded: false,
  };
}

function createActionHarness(): SidebarBucketOpenActions {
  return {
    openBucketContextMenu: vi.fn<SidebarBucketOpenActions["openBucketContextMenu"]>(),
    openBucketFromAuxClick: vi.fn<SidebarBucketOpenActions["openBucketFromAuxClick"]>(),
    openBucketInNewTab: vi.fn<SidebarBucketOpenActions["openBucketInNewTab"]>(),
  };
}

function eventHarness(
  patch: Partial<{
    button: number;
    clientX: number;
    clientY: number;
  }> = {},
): EventHarness {
  return {
    button: 0,
    clientX: 0,
    clientY: 0,
    currentTarget: document.createElement("button"),
    preventDefault: vi.fn<() => void>(),
    stopPropagation: vi.fn<() => void>(),
    ...patch,
  };
}
