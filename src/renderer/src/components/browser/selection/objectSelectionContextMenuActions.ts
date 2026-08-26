import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { dialogSourceFromTab } from "../../../state/dialogSourceFactories.js";
import { selectedRowIdsForTab } from "../../../app/state/appCollectionState.js";
import type { ContextMenuState } from "../../../state/contextMenuStore.js";
import type { ObjectSelectionFocusActions } from "./objectSelectionControllerTypes.js";

export interface ObjectSelectionContextMenuActionsOptions {
  focusActions: ObjectSelectionFocusActions;
  latestActiveTab(): BrowseTabState | undefined;
  latestRows(): ObjectRow[];
  latestVisibleRows(): ObjectRow[];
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
  focusActions,
  latestActiveTab,
  latestRows,
  latestVisibleRows,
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
    const tab = latestActiveTab();
    if (!tab) {
      return;
    }
    const rows = latestRows();
    focusActions.setFocusedRowId(row.id);
    focusActions.setSelectionAnchorRowId(row.id);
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
    const currentSelection = selectedRowIdsForTab(tab, latestRows());
    showContextMenu({
      x,
      y,
      source,
      ...(triggerId ? { triggerId } : {}),
      rows: currentSelection.includes(row.id)
        ? latestVisibleRows().filter((visibleRow) => currentSelection.includes(visibleRow.id))
        : [row],
    });
  }

  return { openContextMenuForRow };
}
