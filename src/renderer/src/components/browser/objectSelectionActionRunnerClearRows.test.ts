import { describe, expect, it, vi } from "vitest";
import {
  activeTab,
  createHarness,
  objectRow,
  type UpdateViewState,
} from "./objectSelectionActionRunnerTestHelpers.js";

describe("objectSelectionActionRunner clear rows", () => {
  it("clears persisted selection, focus, context menus, inspector, and preview", async () => {
    const harness = createHarness({
      activeTab: activeTab({
        selectedKeys: ["reports/a.txt"],
        selectedRowIds: [objectRow("a").id],
      }),
      focusedRowId: objectRow("a").id,
    });

    await harness.actions.clearSelectedRows();

    expect(harness.updateViewState).toHaveBeenCalledWith(
      { selectedKeys: [], selectedRowIds: [] },
      "Selection clear failed",
    );
    expect(harness.focusActions.setSelectedIndexAnchor).toHaveBeenCalledWith(undefined);
    expect(harness.focusActions.setFocusedRowId).toHaveBeenCalledWith(undefined);
    expect(harness.closeContextMenus).toHaveBeenCalledOnce();
    expect(harness.cleanupActions.clearInspectorDetails).toHaveBeenCalledOnce();
    expect(harness.cleanupActions.clearPreview).toHaveBeenCalledOnce();
  });

  it("clears focused-only selection state without persisting an empty selection", async () => {
    const harness = createHarness({
      focusedRowId: objectRow("a").id,
    });

    await harness.actions.clearSelectedRows();

    expect(harness.updateViewState).not.toHaveBeenCalled();
    expect(harness.focusActions.setSelectedIndexAnchor).toHaveBeenCalledWith(undefined);
    expect(harness.focusActions.setFocusedRowId).toHaveBeenCalledWith(undefined);
    expect(harness.closeContextMenus).toHaveBeenCalledOnce();
    expect(harness.cleanupActions.clearInspectorDetails).toHaveBeenCalledOnce();
    expect(harness.cleanupActions.clearPreview).toHaveBeenCalledOnce();
  });

  it("keeps focus and detail state when selection clear persistence fails", async () => {
    const harness = createHarness({
      activeTab: activeTab({
        selectedKeys: ["reports/a.txt"],
        selectedRowIds: [objectRow("a").id],
      }),
      focusedRowId: objectRow("a").id,
      updateViewState: vi.fn<UpdateViewState>(async () => false),
    });

    await harness.actions.clearSelectedRows();

    expect(harness.focusActions.setSelectedIndexAnchor).not.toHaveBeenCalled();
    expect(harness.focusActions.setFocusedRowId).not.toHaveBeenCalled();
    expect(harness.closeContextMenus).not.toHaveBeenCalled();
    expect(harness.cleanupActions.clearInspectorDetails).not.toHaveBeenCalled();
    expect(harness.cleanupActions.clearPreview).not.toHaveBeenCalled();
  });
});
