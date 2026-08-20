import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { dialogSourceFromTab } from "../../../state/dialogSourceFactories.js";
import { selectedRowIdsForTab } from "../../../app/state/appCollectionState.js";
import type { ContextMenuState } from "../../../state/contextMenuStore.js";
import type { ObjectSelectionFocusActions } from "./objectSelectionControllerTypes.js";

export interface ObjectSelectionContextMenuActionsOptions {
  activeTab?: BrowseTabState;
  focusActions: ObjectSelectionFocusActions;
  rows: ObjectRow[];
  visibleRows: ObjectRow[];
  applySelectedRows(selectedRows: ObjectRow[]): Promise<boolean>;
  showContextMenu(menu: ContextMenuState): void;
}

export interface ObjectSelectionContextMenuActions {
  openContextMenuForRow(
    row: ObjectRow,
    index: number,
    x: number,
    y: number,
    triggerId?: string,
  ): Promise<void>;
}

export function createObjectSelectionContextMenuActions({
  activeTab,
  focusActions,
  rows,
  visibleRows,
  applySelectedRows,
  showContextMenu,
}: ObjectSelectionContextMenuActionsOptions): ObjectSelectionContextMenuActions {
  async function openContextMenuForRow(
    row: ObjectRow,
    index: number,
    x: number,
    y: number,
    triggerId?: string,
  ): Promise<void> {
    const tab = activeTab;
    if (!tab) {
      return;
    }
    focusActions.setFocusedRowId(row.id);
    focusActions.setSelectedIndexAnchor(index);
    const selectedRowIds = selectedRowIdsForTab(tab, rows);
    if (!selectedRowIds.includes(row.id)) {
      const updated = await applySelectedRows([row]);
      if (!updated) {
        return;
      }
    }
    const source = dialogSourceFromTab(tab);
    if (!source) {
      return;
    }
    const currentSelection = selectedRowIdsForTab(tab, rows);
    showContextMenu({
      x,
      y,
      source,
      ...(triggerId ? { triggerId } : {}),
      rows: currentSelection.includes(row.id)
        ? visibleRows.filter((visibleRow) => currentSelection.includes(visibleRow.id))
        : [row],
    });
  }

  return { openContextMenuForRow };
}
