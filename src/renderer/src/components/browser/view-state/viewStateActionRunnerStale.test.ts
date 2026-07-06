import { describe, expect, it, vi } from "vitest";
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
    const harness = createViewStateHarness({
      latestActiveTab: () => activeTab({ prefix: "archive/" }),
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
});
