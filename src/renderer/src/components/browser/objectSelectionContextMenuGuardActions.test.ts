import { describe, expect, it, vi } from "vitest";
import {
  contextMenuActiveTab,
  contextMenuObjectRow,
  createContextMenuActionsHarness,
  type ApplySelectedRows,
} from "./objectSelectionContextMenuActionsTestHelpers.js";

describe("objectSelectionContextMenuActions guard paths", () => {
  it("does not open context menus when selection persistence fails", async () => {
    const harness = createContextMenuActionsHarness({
      applySelectedRows: vi.fn<ApplySelectedRows>(async () => false),
    });

    await harness.actions.openContextMenuForRow(contextMenuObjectRow("b"), 2, 64, 96);

    expect(harness.applySelectedRows).toHaveBeenCalledWith([contextMenuObjectRow("b")]);
    expect(harness.showContextMenu).not.toHaveBeenCalled();
  });

  it("does not mutate focus or selection without an active tab", async () => {
    const harness = createContextMenuActionsHarness({ activeTab: undefined });

    await harness.actions.openContextMenuForRow(contextMenuObjectRow("a"), 0, 24, 24);

    expect(harness.focusActions.setFocusedRowId).not.toHaveBeenCalled();
    expect(harness.focusActions.setSelectedIndexAnchor).not.toHaveBeenCalled();
    expect(harness.applySelectedRows).not.toHaveBeenCalled();
    expect(harness.showContextMenu).not.toHaveBeenCalled();
  });

  it("selects rows but does not open menus when the active tab has no object source", async () => {
    const harness = createContextMenuActionsHarness({
      activeTab: contextMenuActiveTab({ bucket: undefined, connectionId: undefined }),
    });

    await harness.actions.openContextMenuForRow(contextMenuObjectRow("a"), 0, 24, 24);

    expect(harness.focusActions.setFocusedRowId).toHaveBeenCalledWith(contextMenuObjectRow("a").id);
    expect(harness.focusActions.setSelectedIndexAnchor).toHaveBeenCalledWith(0);
    expect(harness.applySelectedRows).toHaveBeenCalledWith([contextMenuObjectRow("a")]);
    expect(harness.showContextMenu).not.toHaveBeenCalled();
  });
});
