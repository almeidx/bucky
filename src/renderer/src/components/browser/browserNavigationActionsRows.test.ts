import { describe, expect, it } from "vitest";
import { STALE_PREFIX_NAVIGATION_STATUS } from "./browserNavigationState.js";
import {
  createHarness,
  objectRow,
  prefixRow,
  source,
  tab,
} from "./browserNavigationActionsTestHelpers.js";

describe("browserNavigationActions row opening", () => {
  it("opens prefix rows through navigation and object rows through inspector loading", async () => {
    const harness = createHarness({
      activeTab: tab({ prefix: "" }),
    });

    await harness.actions.openRow(prefixRow("configs/"));
    await harness.actions.openRow(objectRow("configs/manifest.json"));

    expect(harness.updateNavigationState).toHaveBeenCalledWith(
      source(""),
      expect.objectContaining({ prefix: "configs/", loaded: false }),
      "Navigation update failed",
    );
    expect(harness.updateNavigationState).toHaveBeenCalledTimes(1);
    expect(harness.refreshPrefix).toHaveBeenCalledWith(
      expect.objectContaining({ prefix: "configs/" }),
      {
        source: source("configs/"),
        staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
      },
    );
    expect(harness.clearBrowserSelection).toHaveBeenCalledOnce();
    expect(harness.loadInspector).toHaveBeenCalledWith("configs/manifest.json", true);
  });
});
