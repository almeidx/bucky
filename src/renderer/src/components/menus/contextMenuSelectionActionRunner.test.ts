import { describe, expect, it, vi } from "vitest";
import type { ContextMenuState } from "../../state/contextMenuStore.js";
import { STALE_CONTEXT_MENU_STATUS, type ContextMenuActions } from "./contextMenuActionRunner.js";
import { createContextMenuHarness } from "./contextMenuActionRunnerTestHelpers.js";
import { activeTab, objectMenu } from "./contextMenuTestFixtures.js";

describe("contextMenuActionRunner selection actions", () => {
  it("closes active object context menus before running actions", () => {
    const order: string[] = [];
    const menu = objectMenu();
    const harness = createContextMenuHarness({
      closeContextMenu: () => order.push("close"),
      contextMenu: menu,
    });
    const action = vi.fn<(menu: ContextMenuState) => void>(() => order.push("action"));

    harness.actions.runContextMenuAction(action);

    expect(order).toEqual(["close", "action"]);
    expect(action).toHaveBeenCalledWith(menu);
    expect(harness.closeContextMenu).toHaveBeenCalledOnce();
    expect(harness.closeBucketContextMenu).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.page.status).toBe("Ready.");
  });

  it("records stale object context menus without running actions", () => {
    const harness = createContextMenuHarness({
      contextMenu: objectMenu(),
      latestActiveTab: () => activeTab({ prefix: "archive/" }),
      objectPagePatch: { loading: true },
    });
    const action = vi.fn<(menu: ContextMenuState) => void>();

    harness.actions.runContextMenuAction(action);

    expect(harness.closeContextMenu).toHaveBeenCalledOnce();
    expect(harness.closeBucketContextMenu).not.toHaveBeenCalled();
    expect(action).not.toHaveBeenCalled();
    expect(harness.setObjectPage).toHaveBeenCalledOnce();
    expect(harness.page.loading).toBe(true);
    expect(harness.page.status).toBe(STALE_CONTEXT_MENU_STATUS);
  });

  it("does nothing when object context menus are not open", () => {
    const harness = createContextMenuHarness({ contextMenu: undefined });
    const action = vi.fn<Parameters<ContextMenuActions["runContextMenuAction"]>[0]>();

    harness.actions.runContextMenuAction(action);

    expect(harness.closeContextMenu).not.toHaveBeenCalled();
    expect(harness.closeBucketContextMenu).not.toHaveBeenCalled();
    expect(harness.latestActiveTab).not.toHaveBeenCalled();
    expect(action).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
  });
});
