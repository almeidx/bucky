import { describe, expect, it, vi } from "vitest";
import { activeTab, appState, createViewStateHarness } from "./viewStateActionRunnerTestHelpers.js";
import type { ViewStateApi } from "./viewStateActionRunner.js";

type UpdateTab = ViewStateApi["updateTab"];

describe("view state action runner success", () => {
  it("merges patches into active tabs and applies returned app state", async () => {
    const nextState = appState(activeTab({ filterText: "errors" }));
    const harness = createViewStateHarness({
      api: { updateTab: vi.fn<UpdateTab>(async () => nextState) },
    });

    const updated = await harness.actions.updateActiveTab({ filterText: "errors" });

    expect(updated).toBe(true);
    expect(harness.api.updateTab).toHaveBeenCalledWith({
      ...activeTab(),
      filterText: "errors",
    });
    expect(harness.appliedStates).toEqual([nextState]);
    expect(harness.page.status).toBe("Ready.");
  });

  it("falls back to a default tab when no active tab is available", async () => {
    const harness = createViewStateHarness({ activeTab: undefined });

    const updated = await harness.actions.updateActiveTab({ prefix: "logs/" });

    expect(updated).toBe(true);
    expect(harness.api.updateTab).toHaveBeenCalledWith(
      expect.objectContaining({
        prefix: "logs/",
        filterText: "",
        selectedKeys: [],
        selectedRowIds: [],
        loaded: false,
        historyBack: [],
        historyForward: [],
      }),
    );
    expect(harness.appliedStates).toHaveLength(1);
    expect(harness.appliedStates[0]?.tabs[0]).toEqual(
      expect.objectContaining({
        prefix: "logs/",
        loaded: false,
      }),
    );
  });
});
