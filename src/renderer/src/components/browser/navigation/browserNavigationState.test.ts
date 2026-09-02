import { describe, expect, it, vi } from "vitest";
import type { AppState, BrowseTabState } from "../../../../../shared/types.js";
import { dialogSourceFromTab } from "../../../state/dialogSourceFactories.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../../state/objectPageStore.js";
import { makeSnapshot, makeState } from "../../../test/appTestFixtures.js";
import { createTabWriteQueue } from "../view-state/tabWriteQueue.js";
import {
  createBrowserNavigationStateActions,
  STALE_PREFIX_NAVIGATION_STATUS,
} from "./browserNavigationState.js";

type UpdateTab = (tab: BrowseTabState) => Promise<AppState>;

function createHarness(initialTab: BrowseTabState) {
  let active: BrowseTabState | undefined = initialTab;
  let page: ObjectPageState = {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
  };
  const tabWriteQueue = createTabWriteQueue();
  const updateTab = vi.fn<UpdateTab>(async (tab) => stateWithTab(tab));
  const applySnapshot = vi.fn<(snapshot: ReturnType<typeof makeSnapshot>) => void>();
  const actions = createBrowserNavigationStateActions({
    api: { updateTab },
    applySnapshot,
    latestActiveTab: () => active,
    latestSnapshot: () => (active ? makeSnapshot(stateWithTab(active)) : undefined),
    setObjectPage: (update: ObjectPageUpdater) => {
      page = typeof update === "function" ? update(page) : update;
    },
    tabWriteQueue,
  });

  return {
    actions,
    applySnapshot,
    tabWriteQueue,
    updateTab,
    get page() {
      return page;
    },
    setActiveTab(tab: BrowseTabState | undefined) {
      active = tab;
    },
  };
}

function stateWithTab(tab: BrowseTabState): AppState {
  const state = makeState();
  return { ...state, activeTabId: tab.id, tabs: [tab] };
}

function rootTab(): BrowseTabState {
  return makeState({ loaded: true }).tabs[0]!;
}

function targetTab(): BrowseTabState {
  return { ...rootTab(), prefix: "configs/", loaded: false };
}

describe("browser navigation state", () => {
  it("waits for earlier tab writes before persisting the navigation", async () => {
    const harness = createHarness(rootTab());
    const selection = Promise.withResolvers<void>();
    const source = dialogSourceFromTab(rootTab())!;
    void harness.tabWriteQueue.enqueue(() => selection.promise);

    const navigated = harness.actions.updateNavigationState(
      source,
      targetTab(),
      "Navigation update failed",
    );
    await Promise.resolve();
    expect(harness.updateTab).not.toHaveBeenCalled();

    selection.resolve();

    await expect(navigated).resolves.toBe(true);
    expect(harness.updateTab).toHaveBeenCalledWith(targetTab());
    expect(harness.applySnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ state: stateWithTab(targetTab()) }),
    );
    expect(harness.page).toMatchObject({ loading: true, status: "Loading prefix." });
  });

  it("reports a stale navigation when the active tab changed while it waited", async () => {
    const harness = createHarness(rootTab());
    const earlier = Promise.withResolvers<void>();
    const source = dialogSourceFromTab(rootTab())!;
    void harness.tabWriteQueue.enqueue(() => earlier.promise);

    const navigated = harness.actions.updateNavigationState(
      source,
      targetTab(),
      "Navigation update failed",
    );
    harness.setActiveTab({ ...rootTab(), prefix: "archive/" });
    earlier.resolve();

    await expect(navigated).resolves.toBe(false);
    expect(harness.updateTab).not.toHaveBeenCalled();
    expect(harness.applySnapshot).not.toHaveBeenCalled();
    expect(harness.page).toMatchObject({ loading: false, status: STALE_PREFIX_NAVIGATION_STATUS });
  });
});
