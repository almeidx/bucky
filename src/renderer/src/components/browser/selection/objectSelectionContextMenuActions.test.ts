import { describe, expect, it, vi } from "vitest";
import {
  contextMenuActiveTab,
  contextMenuEvent,
  contextMenuObjectRow,
  contextMenuPrefixRow,
  createContextMenuActionsHarness,
  createContextMenuControllerHarness,
  type ApplySelectedRows,
} from "./objectSelectionContextMenuActionsTestHelpers.js";

describe("objectSelectionContextMenuActions", () => {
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
    expect(harness.focusActions.setSelectionAnchorRowId).toHaveBeenCalledWith(
      contextMenuObjectRow("a").id,
    );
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
    expect(harness.focusActions.setSelectionAnchorRowId).toHaveBeenCalledWith(
      contextMenuObjectRow("b").id,
    );
    expect(harness.applySelectedRows).toHaveBeenCalledWith([contextMenuObjectRow("b")]);
    expect(harness.showContextMenu).toHaveBeenCalledWith(
      expect.objectContaining({
        x: 64,
        y: 96,
        rows: [contextMenuObjectRow("b")],
      }),
    );
  });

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
    expect(harness.focusActions.setSelectionAnchorRowId).not.toHaveBeenCalled();
    expect(harness.applySelectedRows).not.toHaveBeenCalled();
    expect(harness.showContextMenu).not.toHaveBeenCalled();
  });

  it("selects rows but does not open menus when the active tab has no object source", async () => {
    const harness = createContextMenuActionsHarness({
      activeTab: contextMenuActiveTab({ bucket: undefined, connectionId: undefined }),
    });

    await harness.actions.openContextMenuForRow(contextMenuObjectRow("a"), 0, 24, 24);

    expect(harness.focusActions.setFocusedRowId).toHaveBeenCalledWith(contextMenuObjectRow("a").id);
    expect(harness.focusActions.setSelectionAnchorRowId).toHaveBeenCalledWith(
      contextMenuObjectRow("a").id,
    );
    expect(harness.applySelectedRows).toHaveBeenCalledWith([contextMenuObjectRow("a")]);
    expect(harness.showContextMenu).not.toHaveBeenCalled();
  });

  it("prevents row context-menu events and applies zero-coordinate fallbacks", async () => {
    const harness = createContextMenuControllerHarness({
      activeTab: contextMenuActiveTab({
        selectedKeys: ["reports/a.txt"],
        selectedRowIds: [contextMenuObjectRow("a").id],
      }),
    });
    const event = contextMenuEvent({ clientX: 0, clientY: 0 });

    await harness.controller.openRowContextMenu(contextMenuObjectRow("a"), 0, event);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
    expect(harness.showContextMenu).toHaveBeenCalledWith(
      expect.objectContaining({
        x: 24,
        y: 24,
        rows: [contextMenuObjectRow("a")],
        triggerId: contextMenuObjectRow("a").id,
      }),
    );
  });
});
