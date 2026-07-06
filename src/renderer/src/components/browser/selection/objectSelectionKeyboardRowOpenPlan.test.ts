import { describe, expect, it } from "vitest";
import { objectSelectionRowOpenKeyboardPlan } from "./objectSelectionKeyboardRowOpenPlan.js";
import { keyboardPlanOptions, keyboardPlanRows } from "./objectSelectionKeyboardPlanTestHelpers.js";

describe("objectSelectionRowOpenKeyboardPlan", () => {
  it("opens the keyboard-focused row with Enter", () => {
    expect(
      objectSelectionRowOpenKeyboardPlan(
        keyboardPlanOptions({ key: "Enter", selectedIndexAnchor: 1 }),
      ),
    ).toMatchObject({
      kind: "open-row",
      preventDefault: true,
      row: keyboardPlanRows[1],
      stopPropagation: false,
    });
  });

  it("ignores row-open keys without an active tab or visible rows", () => {
    expect(
      objectSelectionRowOpenKeyboardPlan(
        keyboardPlanOptions({ activeTab: undefined, key: "Enter" }),
      ),
    ).toEqual({ kind: "noop", preventDefault: false, stopPropagation: false });
    expect(
      objectSelectionRowOpenKeyboardPlan(keyboardPlanOptions({ key: "Enter", visibleRows: [] })),
    ).toEqual({
      kind: "noop",
      preventDefault: false,
      stopPropagation: false,
    });
  });
});
