import { describe, expect, it } from "vitest";
import * as actions from "./contextMenuStoreActions.js";
import * as selectors from "./contextMenuSelectors.js";
import * as core from "./contextMenuStoreCore.js";
import * as barrel from "./contextMenuStore.js";

describe("contextMenuStore barrel", () => {
  it("keeps core store exports wired to the split module", () => {
    expect(barrel.INITIAL_CONTEXT_MENUS_STATE).toBe(core.INITIAL_CONTEXT_MENUS_STATE);
    expect(barrel.contextMenuStore).toBe(core.contextMenuStore);
  });

  it("keeps action exports wired to the split module", () => {
    expect(barrel.closeBucketContextMenu).toBe(actions.closeBucketContextMenu);
    expect(barrel.closeBucketContextMenuForTrigger).toBe(actions.closeBucketContextMenuForTrigger);
    expect(barrel.closeContextMenu).toBe(actions.closeContextMenu);
    expect(barrel.closeContextMenus).toBe(actions.closeContextMenus);
    expect(barrel.showBucketContextMenu).toBe(actions.showBucketContextMenu);
    expect(barrel.showContextMenu).toBe(actions.showContextMenu);
  });

  it("keeps selector hook exports wired to the split module", () => {
    expect(barrel.useBucketContextMenu).toBe(selectors.useBucketContextMenu);
    expect(barrel.useBucketContextMenuOpen).toBe(selectors.useBucketContextMenuOpen);
    expect(barrel.useContextMenu).toBe(selectors.useContextMenu);
    expect(barrel.useContextMenuOpen).toBe(selectors.useContextMenuOpen);
    expect(barrel.useContextMenuState).toBe(selectors.useContextMenuState);
  });
});
