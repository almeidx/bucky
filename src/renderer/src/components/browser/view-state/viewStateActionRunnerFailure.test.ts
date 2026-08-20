import { describe, expect, it, vi } from "vitest";
import { activeTab, createViewStateHarness } from "./viewStateActionRunnerTestHelpers.js";
import { STALE_VIEW_STATE_STATUS, type ViewStateApi } from "./viewStateActionRunner.js";

type UpdateTab = ViewStateApi["updateTab"];

describe("view state action runner failures", () => {
  it("writes labeled failures for still-active updateViewState errors", async () => {
    const harness = createViewStateHarness({
      api: {
        updateTab: vi.fn<UpdateTab>(async () => {
          throw new Error("State store unavailable.");
        }),
      },
    });

    const updated = await harness.actions.updateViewState(
      { filterText: "errors" },
      "Filter update failed",
    );

    expect(updated).toBe(false);
    expect(harness.appliedStates).toEqual([]);
    expect(harness.page.status).toBe("Filter update failed: State store unavailable.");
  });

  it("suppresses raw failures after the source goes stale", async () => {
    // The runner reads the active tab when the action runs, so the tab has to
    // move while `updateTab` is in flight for the update to land stale.
    let current = activeTab();
    const harness = createViewStateHarness({
      api: {
        updateTab: vi.fn<UpdateTab>(async () => {
          current = activeTab({ prefix: "archive/" });
          throw new Error("State store unavailable.");
        }),
      },
      latestActiveTab: () => current,
    });

    const updated = await harness.actions.updateViewState(
      { filterText: "errors" },
      "Filter update failed",
    );

    expect(updated).toBe(false);
    expect(harness.appliedStates).toEqual([]);
    expect(harness.page).toMatchObject({
      loading: false,
      status: STALE_VIEW_STATE_STATUS,
    });
  });
});
