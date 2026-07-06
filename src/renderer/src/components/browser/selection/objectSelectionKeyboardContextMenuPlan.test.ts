import { describe, expect, it } from "vitest";
import {
  isKeyboardContextMenuKey,
  objectSelectionContextMenuKeyboardPlan,
} from "./objectSelectionKeyboardContextMenuPlan.js";
import { keyboardPlanOptions, keyboardPlanRows } from "./objectSelectionKeyboardPlanTestHelpers.js";

describe("objectSelectionContextMenuKeyboardPlan", () => {
  it("identifies keyboard context-menu keys", () => {
    expect(isKeyboardContextMenuKey("ContextMenu", false)).toBe(true);
    expect(isKeyboardContextMenuKey("F10", true)).toBe(true);
    expect(isKeyboardContextMenuKey("F10", false)).toBe(false);
  });

  it("opens the context menu at keyboard focus or the first row", () => {
    expect(
      objectSelectionContextMenuKeyboardPlan(
        keyboardPlanOptions({ key: "ContextMenu", focusedRowId: "object:manifest.json" }),
      ),
    ).toMatchObject({
      kind: "open-context-menu",
      index: 1,
      preventDefault: true,
      row: keyboardPlanRows[1],
      stopPropagation: false,
    });
    expect(
      objectSelectionContextMenuKeyboardPlan(keyboardPlanOptions({ key: "F10", shiftKey: true })),
    ).toMatchObject({
      kind: "open-context-menu",
      index: 0,
      row: keyboardPlanRows[0],
    });
  });

  it("ignores context-menu keys without an active tab or visible rows", () => {
    expect(
      objectSelectionContextMenuKeyboardPlan(
        keyboardPlanOptions({ activeTab: undefined, key: "ContextMenu" }),
      ),
    ).toEqual({ kind: "noop", preventDefault: false, stopPropagation: false });
    expect(
      objectSelectionContextMenuKeyboardPlan(
        keyboardPlanOptions({ key: "ContextMenu", visibleRows: [] }),
      ),
    ).toEqual({ kind: "noop", preventDefault: false, stopPropagation: false });
  });
});
