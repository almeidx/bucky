import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../../../shared/types.js";
import type { BucketContextMenuState } from "../../state/contextMenuStore.js";
import {
  STALE_BUCKET_CONTEXT_MENU_STATUS,
  type ContextMenuActions,
} from "./contextMenuActionRunner.js";
import { createContextMenuHarness } from "./contextMenuActionRunnerTestHelpers.js";
import { activeTab, bucketMenu } from "./contextMenuTestFixtures.js";

describe("contextMenuActionRunner bucket actions", () => {
  it("closes active bucket context menus before running actions", () => {
    const order: string[] = [];
    const menu = bucketMenu();
    const harness = createContextMenuHarness({
      bucketContextMenu: menu,
      closeBucketContextMenu: () => order.push("close"),
    });
    const action = vi.fn<(menu: BucketContextMenuState) => void>(() => order.push("action"));

    harness.actions.runBucketContextMenuAction(action);

    expect(order).toEqual(["close", "action"]);
    expect(action).toHaveBeenCalledWith(menu);
    expect(harness.closeBucketContextMenu).toHaveBeenCalledOnce();
    expect(harness.closeContextMenu).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.page.status).toBe("Ready.");
  });

  it("records stale bucket context menus without running actions", () => {
    const harness = createContextMenuHarness({
      bucketContextMenu: bucketMenu(),
      latestActiveTab: () => activeTab({ connectionId: "connection-2" as ConnectionId }),
      objectPagePatch: { loading: true },
    });
    const action = vi.fn<(menu: BucketContextMenuState) => void>();

    harness.actions.runBucketContextMenuAction(action);

    expect(harness.closeBucketContextMenu).toHaveBeenCalledOnce();
    expect(harness.closeContextMenu).not.toHaveBeenCalled();
    expect(action).not.toHaveBeenCalled();
    expect(harness.setObjectPage).toHaveBeenCalledOnce();
    expect(harness.page.loading).toBe(true);
    expect(harness.page.status).toBe(STALE_BUCKET_CONTEXT_MENU_STATUS);
  });

  it("does nothing when bucket context menus are not open", () => {
    const harness = createContextMenuHarness({ bucketContextMenu: undefined });
    const action = vi.fn<Parameters<ContextMenuActions["runBucketContextMenuAction"]>[0]>();

    harness.actions.runBucketContextMenuAction(action);

    expect(harness.closeBucketContextMenu).not.toHaveBeenCalled();
    expect(harness.closeContextMenu).not.toHaveBeenCalled();
    expect(harness.latestActiveTab).not.toHaveBeenCalled();
    expect(action).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
  });
});
