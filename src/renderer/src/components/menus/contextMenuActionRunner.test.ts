import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, ConnectionId } from "../../../../shared/types.js";
import type { BucketContextMenuState, ContextMenuState } from "../../state/contextMenuStore.js";
import {
  STALE_BUCKET_CONTEXT_MENU_STATUS,
  STALE_CONTEXT_MENU_STATUS,
} from "./contextMenuActionRunner.js";
import { createContextMenuHarness } from "./contextMenuActionRunnerTestHelpers.js";
import { activeTab, bucketMenu, objectMenu } from "./contextMenuTestFixtures.js";

type AnyMenu = BucketContextMenuState | ContextMenuState;
type CloseKey = "closeBucketContextMenu" | "closeContextMenu";
type HarnessOptions = NonNullable<Parameters<typeof createContextMenuHarness>[0]>;
type Harness = ReturnType<typeof createContextMenuHarness>;

interface MenuKindCase {
  closeKey: CloseKey;
  name: string;
  open(onClose?: () => void): { menu: AnyMenu; options: HarnessOptions };
  otherCloseKey: CloseKey;
  run(harness: Harness, menu: AnyMenu | undefined, action: (menu: AnyMenu) => void): void;
  staleStatus: string;
  staleTab(): BrowseTabState;
}

const menuKinds: MenuKindCase[] = [
  {
    closeKey: "closeContextMenu",
    name: "object",
    open(onClose) {
      return { menu: objectMenu(), options: { closeContextMenu: onClose } };
    },
    otherCloseKey: "closeBucketContextMenu",
    run: (harness, menu, action) =>
      harness.actions.runContextMenuAction(menu as ContextMenuState | undefined, action),
    staleStatus: STALE_CONTEXT_MENU_STATUS,
    staleTab: () => activeTab({ prefix: "archive/" }),
  },
  {
    closeKey: "closeBucketContextMenu",
    name: "bucket",
    open(onClose) {
      return { menu: bucketMenu(), options: { closeBucketContextMenu: onClose } };
    },
    otherCloseKey: "closeContextMenu",
    run: (harness, menu, action) =>
      harness.actions.runBucketContextMenuAction(
        menu as BucketContextMenuState | undefined,
        action,
      ),
    staleStatus: STALE_BUCKET_CONTEXT_MENU_STATUS,
    staleTab: () => activeTab({ connectionId: "connection-2" as ConnectionId }),
  },
];

describe("contextMenuActionRunner", () => {
  it.each(menuKinds)("closes active $name context menus before running actions", (kind) => {
    const order: string[] = [];
    const { menu, options } = kind.open(() => order.push("close"));
    const harness = createContextMenuHarness(options);
    const action = vi.fn<(menu: AnyMenu) => void>(() => order.push("action"));

    kind.run(harness, menu, action);

    expect(order).toEqual(["close", "action"]);
    expect(action).toHaveBeenCalledWith(menu);
    expect(harness[kind.closeKey]).toHaveBeenCalledOnce();
    expect(harness[kind.otherCloseKey]).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.page.status).toBe("Ready.");
  });

  it.each(menuKinds)("records stale $name context menus without running actions", (kind) => {
    const { menu, options } = kind.open();
    const harness = createContextMenuHarness({
      ...options,
      latestActiveTab: () => kind.staleTab(),
      objectPagePatch: { loading: true },
    });
    const action = vi.fn<(menu: AnyMenu) => void>();

    kind.run(harness, menu, action);

    expect(harness[kind.closeKey]).toHaveBeenCalledOnce();
    expect(harness[kind.otherCloseKey]).not.toHaveBeenCalled();
    expect(action).not.toHaveBeenCalled();
    expect(harness.setObjectPage).toHaveBeenCalledOnce();
    expect(harness.page.loading).toBe(true);
    expect(harness.page.status).toBe(kind.staleStatus);
  });

  it.each(menuKinds)("does nothing when $name context menus are not open", (kind) => {
    const harness = createContextMenuHarness();
    const action = vi.fn<(menu: AnyMenu) => void>();

    kind.run(harness, undefined, action);

    expect(harness.closeContextMenu).not.toHaveBeenCalled();
    expect(harness.closeBucketContextMenu).not.toHaveBeenCalled();
    expect(harness.latestActiveTab).not.toHaveBeenCalled();
    expect(action).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
  });
});
