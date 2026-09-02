import { describe, expect, it, vi } from "vitest";
import type { AppState, BrowseTabState } from "../../../../../shared/types.js";
import {
  activeTab,
  appState,
  createViewStateHarness,
  source,
} from "./viewStateActionRunnerTestHelpers.js";
import { STALE_VIEW_STATE_STATUS, type ViewStateApi } from "./viewStateActionRunner.js";

type UpdateTab = ViewStateApi["updateTab"];

describe("view state action runner stale results", () => {
  it("suppresses stale successful updates and writes stale status", async () => {
    let active = activeTab();
    const harness = createViewStateHarness({
      latestActiveTab: () => active,
      api: {
        updateTab: vi.fn<UpdateTab>(async (tab) => {
          active = activeTab({ prefix: "archive/" });
          return appState(tab);
        }),
      },
    });

    const updated = await harness.actions.updateActiveTab(
      { filterText: "errors" },
      { source, staleStatus: "Selection changed." },
    );

    expect(updated).toBe(false);
    expect(harness.api.updateTab).toHaveBeenCalledOnce();
    expect(harness.appliedStates).toEqual([]);
    expect(harness.page).toMatchObject({
      loading: false,
      status: "Selection changed.",
    });
  });

  it("treats returned app states without the target active tab as stale", async () => {
    const harness = createViewStateHarness({
      api: {
        updateTab: vi.fn<UpdateTab>(async () => appState(activeTab({ prefix: "archive/" }))),
      },
    });

    const updated = await harness.actions.updateActiveTab({ filterText: "errors" }, { source });

    expect(updated).toBe(false);
    expect(harness.appliedStates).toEqual([]);
    expect(harness.page).toMatchObject({
      loading: false,
      status: STALE_VIEW_STATE_STATUS,
    });
  });

  it("drops a queued update whose tab context was replaced before it started", async () => {
    let active: BrowseTabState = activeTab();
    const navigation = Promise.withResolvers<AppState>();
    const harness = createViewStateHarness({
      latestActiveTab: () => active,
      api: {
        updateTab: vi.fn<UpdateTab>(async (tab) => {
          if (tab.prefix === "archive/") {
            return navigation.promise;
          }
          return appState(tab);
        }),
      },
    });
    const initialStatus = harness.page.status;

    const navigated = harness.actions.updateActiveTab({ prefix: "archive/" });
    const selected = harness.actions.updateActiveTab(
      { selectedKeys: ["reports/a.txt"] },
      { source },
    );
    await Promise.resolve();
    expect(harness.api.updateTab).toHaveBeenCalledOnce();

    active = activeTab({ prefix: "archive/" });
    navigation.resolve(appState(active));

    await expect(navigated).resolves.toBe(true);
    await expect(selected).resolves.toBe(false);
    expect(harness.api.updateTab).toHaveBeenCalledOnce();
    expect(harness.appliedStates).toEqual([appState(active)]);
    expect(harness.page.status).toBe(initialStatus);
  });
});
