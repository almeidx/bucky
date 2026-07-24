import { describe, expect, it } from "vitest";
import {
  isKeyboardNavigationKey,
  objectSelectionNavigationKeyboardPlan,
} from "./objectSelectionKeyboardNavigationPlan.js";
import { keyboardPlanOptions, keyboardPlanRows } from "./objectSelectionKeyboardPlanTestHelpers.js";

describe("objectSelectionNavigationKeyboardPlan", () => {
  it("identifies keyboard navigation keys", () => {
    for (const key of ["ArrowDown", "ArrowUp", "End", "Home", "PageDown", "PageUp"]) {
      expect(isKeyboardNavigationKey(key)).toBe(true);
    }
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

  it("preserves the range anchor for shifted boundary and page jumps", () => {
    expect(
      objectSelectionNavigationKeyboardPlan(
        keyboardPlanOptions({
          focusedRowId: "object:manifest.json",
          key: "Home",
          selectedIndexAnchor: 1,
          shiftKey: true,
        }),
      ),
    ).toMatchObject({
      focusedRow: keyboardPlanRows[0],
      selectedIndexAnchor: 1,
      selectedRows: keyboardPlanRows.slice(0, 2),
    });
    expect(
      objectSelectionNavigationKeyboardPlan(
        keyboardPlanOptions({
          focusedRowId: "object:manifest.json",
          key: "PageDown",
          pageSize: 1,
          selectedIndexAnchor: 1,
          shiftKey: true,
        }),
      ),
    ).toMatchObject({
      focusedRow: keyboardPlanRows[2],
      selectedIndexAnchor: 1,
      selectedRows: keyboardPlanRows.slice(1),
    });
  });

  it("jumps to the first and last visible rows with Home and End", () => {
    expect(
      objectSelectionNavigationKeyboardPlan(
        keyboardPlanOptions({
          focusedRowId: "object:manifest.json",
          key: "Home",
        }),
      ),
    ).toMatchObject({
      focusedRow: keyboardPlanRows[0],
      selectedIndexAnchor: 0,
      selectedRows: [keyboardPlanRows[0]],
    });
    expect(
      objectSelectionNavigationKeyboardPlan(
        keyboardPlanOptions({
          focusedRowId: "object:manifest.json",
          key: "End",
        }),
      ),
    ).toMatchObject({
      focusedRow: keyboardPlanRows[2],
      selectedIndexAnchor: 2,
      selectedRows: [keyboardPlanRows[2]],
    });
  });

  it("moves by the viewport page size and clamps at the list edges", () => {
    expect(
      objectSelectionNavigationKeyboardPlan(
        keyboardPlanOptions({
          focusedRowId: keyboardPlanRows[0]!.id,
          key: "PageDown",
          pageSize: 2,
        }),
      ),
    ).toMatchObject({
      focusedRow: keyboardPlanRows[2],
      selectedIndexAnchor: 2,
      selectedRows: [keyboardPlanRows[2]],
    });
    expect(
      objectSelectionNavigationKeyboardPlan(
        keyboardPlanOptions({
          focusedRowId: keyboardPlanRows[2]!.id,
          key: "PageUp",
          pageSize: 2,
        }),
      ),
    ).toMatchObject({
      focusedRow: keyboardPlanRows[0],
      selectedIndexAnchor: 0,
      selectedRows: [keyboardPlanRows[0]],
    });
  });

  it("enters an unfocused grid at the directional page edge", () => {
    expect(
      objectSelectionNavigationKeyboardPlan(keyboardPlanOptions({ key: "PageDown", pageSize: 2 })),
    ).toMatchObject({
      focusedRow: keyboardPlanRows[0],
      selectedRows: [keyboardPlanRows[0]],
    });
    expect(
      objectSelectionNavigationKeyboardPlan(keyboardPlanOptions({ key: "PageUp", pageSize: 2 })),
    ).toMatchObject({
      focusedRow: keyboardPlanRows[2],
      selectedRows: [keyboardPlanRows[2]],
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
