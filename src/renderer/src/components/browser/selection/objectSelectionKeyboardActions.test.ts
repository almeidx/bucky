import { describe, expect, it, vi } from "vitest";
import type { ObjectRow } from "../../../../../shared/types.js";
import type { ObjectSelectionFocusActions } from "./objectSelectionControllerTypes.js";
import {
  createObjectSelectionKeyboardActions,
  type ObjectSelectionKeyboardActionsOptions,
} from "./objectSelectionKeyboardActions.js";
import type { ObjectSelectionKeyboardPlan } from "./objectSelectionKeyboardPlan.js";

describe("objectSelectionKeyboardActions", () => {
  it("clears selection for clear-selection plans", async () => {
    const harness = createHarness();

    await harness.actions.executeKeyboardPlan({
      kind: "clear-selection",
      preventDefault: true,
      stopPropagation: true,
    });

    expect(harness.clearSelectedRows).toHaveBeenCalledOnce();
    expect(harness.applySelectedRows).not.toHaveBeenCalled();
  });

  it("opens keyboard context menus at the supplied coordinates", async () => {
    const harness = createHarness();
    const plan: ObjectSelectionKeyboardPlan = {
      kind: "open-context-menu",
      index: 1,
      preventDefault: true,
      row: objectRow("b"),
      stopPropagation: false,
    };

    await harness.actions.executeKeyboardPlan(plan, {
      contextMenuPosition: { x: 124, y: 248 },
    });

    expect(harness.openContextMenuForRow).toHaveBeenCalledWith(objectRow("b"), 1, 124, 248);
  });

  it("uses the existing keyboard context-menu fallback without supplied coordinates", async () => {
    const harness = createHarness();

    await harness.actions.executeKeyboardPlan({
      kind: "open-context-menu",
      index: 0,
      preventDefault: true,
      row: objectRow("a"),
      stopPropagation: false,
    });

    expect(harness.openContextMenuForRow).toHaveBeenCalledWith(objectRow("a"), 0, 24, 48);
  });

  it("writes focus and applies selected rows for selection plans", async () => {
    const harness = createHarness();

    await harness.actions.executeKeyboardPlan({
      focusedRow: objectRow("b"),
      kind: "select-rows",
      preventDefault: true,
      selectedIndexAnchor: 1,
      selectedRows: [objectRow("a"), objectRow("b")],
      stopPropagation: false,
    });

    expect(harness.focusActions.setFocusedRowId).toHaveBeenCalledWith(objectRow("b").id);
    expect(harness.focusActions.setSelectedIndexAnchor).toHaveBeenCalledWith(1);
    expect(harness.applySelectedRows).toHaveBeenCalledWith([objectRow("a"), objectRow("b")]);
  });

  it("opens rows for open-row plans and ignores noop plans", async () => {
    const harness = createHarness();

    await harness.actions.executeKeyboardPlan({
      kind: "open-row",
      preventDefault: true,
      row: objectRow("a"),
      stopPropagation: false,
    });
    await harness.actions.executeKeyboardPlan({
      kind: "noop",
      preventDefault: false,
      stopPropagation: false,
    });

    expect(harness.openRow).toHaveBeenCalledWith(objectRow("a"));
    expect(harness.clearSelectedRows).not.toHaveBeenCalled();
    expect(harness.applySelectedRows).not.toHaveBeenCalled();
  });
});

function createHarness() {
  const focusActions: ObjectSelectionFocusActions = {
    setFocusedRowId: vi.fn<(rowId: string | undefined) => void>(),
    setSelectedIndexAnchor: vi.fn<(index: number | undefined) => void>(),
  };
  const applySelectedRows = vi.fn<ObjectSelectionKeyboardActionsOptions["applySelectedRows"]>(
    async () => true,
  );
  const clearSelectedRows = vi.fn<ObjectSelectionKeyboardActionsOptions["clearSelectedRows"]>(
    async () => undefined,
  );
  const openContextMenuForRow = vi.fn<
    ObjectSelectionKeyboardActionsOptions["openContextMenuForRow"]
  >(async () => undefined);
  const openRow = vi.fn<ObjectSelectionKeyboardActionsOptions["openRow"]>(async () => undefined);
  const actions = createObjectSelectionKeyboardActions({
    focusActions,
    applySelectedRows,
    clearSelectedRows,
    openContextMenuForRow,
    openRow,
  });

  return {
    actions,
    applySelectedRows,
    clearSelectedRows,
    focusActions,
    openContextMenuForRow,
    openRow,
  };
}

function objectRow(name: "a" | "b"): ObjectRow {
  return {
    id: `object:reports/${name}.txt`,
    type: "object",
    key: `reports/${name}.txt`,
    displayName: `${name}.txt`,
  };
}
