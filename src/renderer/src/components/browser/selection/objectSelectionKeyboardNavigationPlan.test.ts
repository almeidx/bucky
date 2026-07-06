import { describe, expect, it } from "vitest";
import {
  isKeyboardNavigationKey,
  objectSelectionNavigationKeyboardPlan,
} from "./objectSelectionKeyboardNavigationPlan.js";
import { keyboardPlanOptions, keyboardPlanRows } from "./objectSelectionKeyboardPlanTestHelpers.js";

describe("objectSelectionNavigationKeyboardPlan", () => {
  it("identifies keyboard navigation keys", () => {
    expect(isKeyboardNavigationKey("ArrowDown")).toBe(true);
    expect(isKeyboardNavigationKey("ArrowUp")).toBe(true);
    expect(isKeyboardNavigationKey("Enter")).toBe(false);
  });

  it("selects the next row and clamps keyboard movement", () => {
    expect(
      objectSelectionNavigationKeyboardPlan(keyboardPlanOptions({ key: "ArrowDown" })),
    ).toMatchObject({
      focusedRow: keyboardPlanRows[0],
      kind: "select-rows",
      selectedIndexAnchor: 0,
      selectedRows: [keyboardPlanRows[0]],
    });
    expect(
      objectSelectionNavigationKeyboardPlan(keyboardPlanOptions({ key: "ArrowUp" })),
    ).toMatchObject({
      focusedRow: keyboardPlanRows[2],
      kind: "select-rows",
      selectedIndexAnchor: 2,
      selectedRows: [keyboardPlanRows[2]],
    });
  });

  it("extends keyboard range selection from an existing anchor", () => {
    expect(
      objectSelectionNavigationKeyboardPlan(
        keyboardPlanOptions({
          focusedRowId: "object:manifest.json",
          key: "ArrowDown",
          selectedIndexAnchor: 0,
          shiftKey: true,
        }),
      ),
    ).toMatchObject({
      focusedRow: keyboardPlanRows[2],
      kind: "select-rows",
      selectedIndexAnchor: 0,
      selectedRows: keyboardPlanRows,
    });
  });

  it("uses the current row as the range anchor when no anchor is valid", () => {
    expect(
      objectSelectionNavigationKeyboardPlan(
        keyboardPlanOptions({
          focusedRowId: "object:manifest.json",
          key: "ArrowDown",
          selectedIndexAnchor: 99,
          shiftKey: true,
        }),
      ),
    ).toMatchObject({
      focusedRow: keyboardPlanRows[2],
      kind: "select-rows",
      selectedIndexAnchor: 1,
      selectedRows: keyboardPlanRows.slice(1),
    });
  });

  it("ignores navigation without an active tab, visible rows, or a navigation key", () => {
    expect(
      objectSelectionNavigationKeyboardPlan(
        keyboardPlanOptions({ activeTab: undefined, key: "ArrowDown" }),
      ),
    ).toEqual({ kind: "noop", preventDefault: false, stopPropagation: false });
    expect(
      objectSelectionNavigationKeyboardPlan(
        keyboardPlanOptions({ key: "ArrowDown", visibleRows: [] }),
      ),
    ).toEqual({ kind: "noop", preventDefault: false, stopPropagation: false });
    expect(objectSelectionNavigationKeyboardPlan(keyboardPlanOptions({ key: "Enter" }))).toEqual({
      kind: "noop",
      preventDefault: false,
      stopPropagation: false,
    });
  });
});
