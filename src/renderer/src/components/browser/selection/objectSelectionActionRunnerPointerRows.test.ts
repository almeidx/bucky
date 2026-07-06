import { describe, expect, it } from "vitest";
import {
  createHarness,
  objectRow,
  pointerModifiers,
  prefixRow,
} from "./objectSelectionActionRunnerTestHelpers.js";

describe("objectSelectionActionRunner pointer rows", () => {
  it("selects pointer rows with focus and anchor updates", async () => {
    const harness = createHarness();

    await harness.actions.selectRow(objectRow("b"), 2, pointerModifiers());

    expect(harness.focusActions.setFocusedRowId).toHaveBeenCalledWith(objectRow("b").id);
    expect(harness.focusActions.setSelectedIndexAnchor).toHaveBeenCalledWith(2);
    expect(harness.updateViewState).toHaveBeenCalledWith(
      {
        selectedKeys: ["reports/b.txt"],
        selectedRowIds: [objectRow("b").id],
      },
      "Selection update failed",
    );
  });

  it("does not focus or persist pointer rows without an active tab", async () => {
    const harness = createHarness({ activeTab: undefined });

    await harness.actions.selectRow(objectRow("a"), 0, pointerModifiers());

    expect(harness.focusActions.setFocusedRowId).not.toHaveBeenCalled();
    expect(harness.focusActions.setSelectedIndexAnchor).not.toHaveBeenCalled();
    expect(harness.updateViewState).not.toHaveBeenCalled();
  });

  it("keeps the existing anchor for shifted pointer selections", async () => {
    const harness = createHarness({ selectedIndexAnchor: 0 });

    await harness.actions.selectRow(objectRow("b"), 2, pointerModifiers({ shiftKey: true }));

    expect(harness.focusActions.setFocusedRowId).toHaveBeenCalledWith(objectRow("b").id);
    expect(harness.focusActions.setSelectedIndexAnchor).not.toHaveBeenCalled();
    expect(harness.updateViewState).toHaveBeenCalledWith(
      {
        selectedKeys: ["reports/a.txt", "reports/", "reports/b.txt"],
        selectedRowIds: [objectRow("a").id, prefixRow().id, objectRow("b").id],
      },
      "Selection update failed",
    );
  });

  it("keeps pre-persistence focus and anchor updates when pointer selection persistence fails", async () => {
    const harness = createHarness({
      updateViewState: async () => false,
    });

    await harness.actions.selectRow(objectRow("b"), 2, pointerModifiers());

    expect(harness.focusActions.setFocusedRowId).toHaveBeenCalledWith(objectRow("b").id);
    expect(harness.focusActions.setSelectedIndexAnchor).toHaveBeenCalledWith(2);
    expect(harness.loadInspector).not.toHaveBeenCalled();
    expect(harness.cleanupActions.clearInspectorDetails).not.toHaveBeenCalled();
    expect(harness.cleanupActions.clearPreview).not.toHaveBeenCalled();
  });

  it("selects all visible rows from the first row", async () => {
    const harness = createHarness();

    await harness.actions.selectAllLoaded();

    expect(harness.focusActions.setSelectedIndexAnchor).toHaveBeenCalledWith(0);
    expect(harness.focusActions.setFocusedRowId).toHaveBeenCalledWith(objectRow("a").id);
    expect(harness.updateViewState).toHaveBeenCalledWith(
      {
        selectedKeys: ["reports/a.txt", "reports/", "reports/b.txt"],
        selectedRowIds: [objectRow("a").id, prefixRow().id, objectRow("b").id],
      },
      "Selection update failed",
    );
  });

  it("does not focus or persist select-all when no rows are visible", async () => {
    const harness = createHarness({ visibleRows: [] });

    await harness.actions.selectAllLoaded();

    expect(harness.focusActions.setSelectedIndexAnchor).not.toHaveBeenCalled();
    expect(harness.focusActions.setFocusedRowId).not.toHaveBeenCalled();
    expect(harness.updateViewState).not.toHaveBeenCalled();
  });
});
