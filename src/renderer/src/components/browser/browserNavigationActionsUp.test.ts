import { describe, expect, it } from "vitest";
import { STALE_PREFIX_NAVIGATION_STATUS } from "./browserNavigationState.js";
import { createHarness, source, tab } from "./browserNavigationActionsTestHelpers.js";

describe("browserNavigationActions parent navigation", () => {
  it("navigates to the parent prefix after persisting tab state", async () => {
    const harness = createHarness({
      activeTab: tab({
        prefix: "configs/database/",
        selectedKeys: ["configs/database/manifest.json"],
        selectedRowIds: ["object:configs/database/manifest.json"],
      }),
    });

    await harness.actions.navigateUp();

    expect(harness.updateNavigationState).toHaveBeenCalledWith(
      source("configs/database/"),
      expect.objectContaining({
        prefix: "configs/",
        sort: undefined,
        selectedKeys: [],
        selectedRowIds: [],
        loaded: false,
        historyBack: [
          expect.objectContaining({
            bucket: "example-backups",
            prefix: "configs/database/",
          }),
        ],
        historyForward: [],
      }),
      "Navigation update failed",
    );
    expect(harness.clearBrowserSelection).toHaveBeenCalledOnce();
    expect(harness.refreshPrefix).toHaveBeenCalledWith(
      expect.objectContaining({ prefix: "configs/" }),
      {
        source: source("configs/"),
        staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
      },
    );
  });
});
