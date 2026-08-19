import { describe, expect, it } from "vitest";
import {
  isKeyboardContextMenuKey,
  objectSelectionContextMenuKeyboardPlan,
} from "./objectSelectionKeyboardContextMenuPlan.js";
import {
  isKeyboardNavigationKey,
  objectSelectionNavigationKeyboardPlan,
} from "./objectSelectionKeyboardNavigationPlan.js";
import { objectSelectionKeyboardPlan } from "./objectSelectionKeyboardPlan.js";
import { keyboardPlanOptions, keyboardPlanRows } from "./objectSelectionKeyboardPlanTestHelpers.js";
import { objectSelectionRowOpenKeyboardPlan } from "./objectSelectionKeyboardRowOpenPlan.js";

const noopPlan = { kind: "noop", preventDefault: false, stopPropagation: false };

describe("objectSelectionKeyboardPlan", () => {
  it("ignores handled keys while the preview overlay is open", () => {
    for (const key of [
      "Escape",
      "ContextMenu",
      "ArrowDown",
      "Home",
      "End",
      "PageUp",
      "PageDown",
      "Enter",
    ]) {
      expect(
        objectSelectionKeyboardPlan(
          keyboardPlanOptions({
            key,
            previewOverlayOpen: true,
          }),
        ),
      ).toEqual(noopPlan);
    }
  });

  it("plans Escape selection cleanup without requiring an active tab", () => {
    expect(
      objectSelectionKeyboardPlan(
        keyboardPlanOptions({
          activeTab: undefined,
          key: "Escape",
        }),
      ),
    ).toEqual({ kind: "clear-selection", preventDefault: true, stopPropagation: true });
  });

  it("returns noop for keys outside the dispatcher", () => {
    expect(objectSelectionKeyboardPlan(keyboardPlanOptions({ key: "F10" }))).toEqual(noopPlan);
  });

  it.each([
    { name: "context-menu", key: "ContextMenu", plan: objectSelectionContextMenuKeyboardPlan },
    { name: "navigation", key: "ArrowDown", plan: objectSelectionNavigationKeyboardPlan },
    { name: "row-open", key: "Enter", plan: objectSelectionRowOpenKeyboardPlan },
  ])("ignores $name keys without an active tab or visible rows", ({ key, plan }) => {
    expect(plan(keyboardPlanOptions({ activeTab: undefined, key }))).toEqual(noopPlan);
    expect(plan(keyboardPlanOptions({ key, visibleRows: [] }))).toEqual(noopPlan);
  });
});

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
});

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
});

describe("objectSelectionNavigationKeyboardPlan", () => {
  it("identifies keyboard navigation keys", () => {
    for (const key of ["ArrowDown", "ArrowUp", "End", "Home", "PageDown", "PageUp"]) {
      expect(isKeyboardNavigationKey(key)).toBe(true);
    }
    expect(isKeyboardNavigationKey("Enter")).toBe(false);
    expect(objectSelectionNavigationKeyboardPlan(keyboardPlanOptions({ key: "Enter" }))).toEqual(
      noopPlan,
    );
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

  it.each([
    { key: "Home", focusedRowId: "object:manifest.json", pageSize: 10, expectedIndex: 0 },
    { key: "End", focusedRowId: "object:manifest.json", pageSize: 10, expectedIndex: 2 },
    { key: "PageDown", focusedRowId: keyboardPlanRows[0]!.id, pageSize: 2, expectedIndex: 2 },
    { key: "PageUp", focusedRowId: keyboardPlanRows[2]!.id, pageSize: 2, expectedIndex: 0 },
  ])(
    "moves the keyboard focus to row $expectedIndex with $key",
    ({ key, focusedRowId, pageSize, expectedIndex }) => {
      expect(
        objectSelectionNavigationKeyboardPlan(keyboardPlanOptions({ focusedRowId, key, pageSize })),
      ).toMatchObject({
        focusedRow: keyboardPlanRows[expectedIndex],
        selectedIndexAnchor: expectedIndex,
        selectedRows: [keyboardPlanRows[expectedIndex]],
      });
    },
  );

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
});
