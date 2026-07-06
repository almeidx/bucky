import { describe, expect, it } from "vitest";
import { STALE_PREFIX_NAVIGATION_STATUS } from "./browserNavigationState.js";
import {
  connectionId,
  createHarness,
  source,
  tab,
  tabId,
} from "./browserNavigationActionsTestHelpers.js";

describe("browserNavigationActions history", () => {
  it("navigates same-bucket history without visible-bucket loading", async () => {
    const harness = createHarness({
      activeTab: tab({
        prefix: "",
        historyBack: [],
        historyForward: [{ connectionId, bucket: "example-backups", prefix: "configs/" }],
      }),
    });

    await harness.actions.navigateHistory("forward");

    expect(harness.updateNavigationState).toHaveBeenCalledWith(
      source(""),
      expect.objectContaining({
        prefix: "configs/",
        historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
        historyForward: [],
      }),
      "Navigation update failed",
    );
    expect(harness.loadBucketsWithVisibleBucket).not.toHaveBeenCalled();
    expect(harness.refreshPrefix).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: "example-backups", prefix: "configs/" }),
      {
        source: source("configs/"),
        staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
      },
    );
  });

  it("navigates history across buckets and loads the visible target bucket", async () => {
    const harness = createHarness({
      activeTab: tab({
        bucket: "example-backups",
        prefix: "configs/",
        historyBack: [{ connectionId, bucket: "reports", prefix: "archive/" }],
        historyForward: [],
      }),
    });

    await harness.actions.navigateHistory("back");

    expect(harness.updateNavigationState).toHaveBeenCalledWith(
      source("configs/"),
      expect.objectContaining({
        bucket: "reports",
        prefix: "archive/",
        historyBack: [],
        historyForward: [{ connectionId, bucket: "example-backups", prefix: "configs/" }],
      }),
      "Navigation update failed",
    );
    expect(harness.loadBucketsWithVisibleBucket).toHaveBeenCalledWith(
      connectionId,
      "reports",
      "unverified",
      { source: { tabId, connectionId } },
    );
    expect(harness.refreshPrefix).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: "reports", prefix: "archive/" }),
      {
        source: { ...source("archive/"), bucket: "reports" },
        staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
      },
    );
  });
});
