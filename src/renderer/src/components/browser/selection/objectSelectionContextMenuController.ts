import type { MouseEvent } from "react";
import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import type { ContextMenuState } from "../../../state/contextMenuStore.js";
import type { ObjectSelectionFocusActions } from "./objectSelectionControllerTypes.js";
import { createObjectSelectionContextMenuActions } from "./objectSelectionContextMenuActions.js";

export interface ObjectSelectionContextMenuContext {
  activeTab?: BrowseTabState;
  focusActions: ObjectSelectionFocusActions;
  rows: ObjectRow[];
  visibleRows: ObjectRow[];
  applySelectedRows(selectedRows: ObjectRow[]): Promise<boolean>;
  showContextMenu(menu: ContextMenuState): void;
}

export interface ObjectSelectionContextMenuController {
  openContextMenuForRow(row: ObjectRow, index: number, x: number, y: number): Promise<void>;
  openRowContextMenu(
    row: ObjectRow,
    index: number,
    event: MouseEvent<HTMLTableRowElement>,
  ): Promise<void>;
}

export function createObjectSelectionContextMenuController({
  activeTab,
  focusActions,
  rows,
  visibleRows,
  applySelectedRows,
  showContextMenu,
}: ObjectSelectionContextMenuContext): ObjectSelectionContextMenuController {
  const { openContextMenuForRow } = createObjectSelectionContextMenuActions({
    activeTab,
    focusActions,
    rows,
    visibleRows,
    applySelectedRows,
    showContextMenu,
  });

  async function openRowContextMenu(
    row: ObjectRow,
    index: number,
    event: MouseEvent<HTMLTableRowElement>,
  ): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    await openContextMenuForRow(row, index, event.clientX || 24, event.clientY || 24, row.id);
  }

  return { openContextMenuForRow, openRowContextMenu };
}
