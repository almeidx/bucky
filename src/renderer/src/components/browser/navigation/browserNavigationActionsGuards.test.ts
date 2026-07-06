import { describe, expect, it } from "vitest";
import {
  connectionId,
  createHarness,
  objectRow,
  tab,
} from "./browserNavigationActionsTestHelpers.js";

describe("browserNavigationActions guards", () => {
  it("does not navigate without an active loaded bucket tab", async () => {
    const harness = createHarness({ activeTab: undefined });

    await harness.actions.navigateHistory("back");
    await harness.actions.navigateUp();
    await harness.actions.openRow(objectRow());

    expect(harness.updateNavigationState).not.toHaveBeenCalled();
    expect(harness.clearBrowserSelection).not.toHaveBeenCalled();
    expect(harness.loadBucketsWithVisibleBucket).not.toHaveBeenCalled();
    expect(harness.loadInspector).not.toHaveBeenCalled();
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
  });

  it("does not navigate when no history target or parent prefix is available", async () => {
    const harness = createHarness({ activeTab: tab({ prefix: "" }) });

    await harness.actions.navigateHistory("back");
    await harness.actions.navigateHistory("forward");
    await harness.actions.navigateUp();

    expect(harness.updateNavigationState).not.toHaveBeenCalled();
    expect(harness.clearBrowserSelection).not.toHaveBeenCalled();
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
  });

  it("does not navigate when a bucket source cannot be built", async () => {
    const harness = createHarness({
      activeTab: tab({
        bucket: undefined,
        historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
      }),
    });

    await harness.actions.navigateHistory("back");
    await harness.actions.navigateUp();
    await harness.actions.openRow(objectRow());

    expect(harness.updateNavigationState).not.toHaveBeenCalled();
    expect(harness.clearBrowserSelection).not.toHaveBeenCalled();
    expect(harness.loadBucketsWithVisibleBucket).not.toHaveBeenCalled();
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
    expect(harness.loadInspector).toHaveBeenCalledWith("configs/manifest.json", true);
  });

  it("does not clean up or refresh when navigation persistence is not current", async () => {
    const harness = createHarness({
      activeTab: tab({ prefix: "configs/database/" }),
      updateNavigationState: async () => false,
    });

    await harness.actions.navigateUp();

    expect(harness.clearBrowserSelection).not.toHaveBeenCalled();
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
    expect(harness.loadBucketsWithVisibleBucket).not.toHaveBeenCalled();
  });
});
