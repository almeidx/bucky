import { describe, expect, it } from "vitest";
import {
  contextMenuActiveTab,
  contextMenuObjectRow,
  contextMenuPrefixRow,
  createContextMenuActionsHarness,
} from "./objectSelectionContextMenuActionsTestHelpers.js";

describe("objectSelectionContextMenuActions open paths", () => {
  it("opens selected-row context menus with the visible selected row snapshot", async () => {
    const rows = [contextMenuObjectRow("a"), contextMenuPrefixRow(), contextMenuObjectRow("b")];
    const visibleRows = [contextMenuObjectRow("b"), contextMenuObjectRow("a")];
    const harness = createContextMenuActionsHarness({
      activeTab: contextMenuActiveTab({
        selectedKeys: ["reports/a.txt", "reports/b.txt"],
        selectedRowIds: [contextMenuObjectRow("a").id, contextMenuObjectRow("b").id],
      }),
      rows,
      visibleRows,
    });

    await harness.actions.openContextMenuForRow(contextMenuObjectRow("a"), 1, 120, 240);

    expect(harness.focusActions.setFocusedRowId).toHaveBeenCalledWith(contextMenuObjectRow("a").id);
    expect(harness.focusActions.setSelectedIndexAnchor).toHaveBeenCalledWith(1);
    expect(harness.applySelectedRows).not.toHaveBeenCalled();
    expect(harness.showContextMenu).toHaveBeenCalledWith({
      x: 120,
      y: 240,
      source: {
        tabId: "tab-1",
        connectionId: "connection-1",
        bucket: "example-backups",
        prefix: "reports/",
      },
      rows: [contextMenuObjectRow("b"), contextMenuObjectRow("a")],
    });
  });

  it("selects unselected rows before opening a single-row context menu", async () => {
    const harness = createContextMenuActionsHarness({
      activeTab: contextMenuActiveTab({
        selectedKeys: ["reports/a.txt"],
        selectedRowIds: [contextMenuObjectRow("a").id],
      }),
    });

    await harness.actions.openContextMenuForRow(contextMenuObjectRow("b"), 2, 64, 96);

    expect(harness.focusActions.setFocusedRowId).toHaveBeenCalledWith(contextMenuObjectRow("b").id);
    expect(harness.focusActions.setSelectedIndexAnchor).toHaveBeenCalledWith(2);
    expect(harness.applySelectedRows).toHaveBeenCalledWith([contextMenuObjectRow("b")]);
    expect(harness.showContextMenu).toHaveBeenCalledWith(
      expect.objectContaining({
        x: 64,
        y: 96,
        rows: [contextMenuObjectRow("b")],
      }),
    );
  });
});
