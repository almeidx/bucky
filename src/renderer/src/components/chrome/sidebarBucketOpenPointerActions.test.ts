import { describe, expect, it } from "vitest";
import {
  bucket,
  connectionId,
  createHarness,
  tabId,
} from "./sidebarBucketOpenActionsTestHelpers.js";

describe("sidebar bucket open pointer actions", () => {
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

  it("starts new-tab opens from middle-clicks only", async () => {
    const harness = createHarness();

    expect(harness.actions.openBucketFromAuxClick("logs", { button: 0 })).toBe(false);
    expect(harness.actions.openBucketFromAuxClick("logs", { button: 1 })).toBe(true);

    expect(harness.api.updateTab).toHaveBeenCalledOnce();
  });
});
