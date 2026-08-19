import { type KeyboardEvent, type RefObject } from "react";
import { type BrowseTabState, type ObjectRow } from "../../../../../shared/types.js";
import {
  type ObjectSelectionCleanupActions,
  type ObjectSelectionFocusActions,
} from "./objectSelectionControllerTypes.js";
import { createObjectSelectionKeyboardActions } from "./objectSelectionKeyboardActions.js";
import { createObjectSelectionKeyboardEventHandler } from "./objectSelectionKeyboardEventHandler.js";
import {
  currentKeyboardRowIndex as keyboardRowIndex,
  rowAtKeyboardFocus as keyboardFocusRow,
} from "./objectSelectionKeyboardFocus.js";

export function createObjectSelectionKeyboardController({
  activeTab,
  cleanupActions,
  focusActions,
  focusedRowId,
  rows,
  selectedIndexAnchor,
  tableRef,
  visibleRows,
  applySelectedRows,
  clearSelectedRows,
  openContextMenuForRow,
  openRow,
}: ObjectSelectionKeyboardContext): ObjectSelectionKeyboardController {
  const { executeKeyboardPlan } = createObjectSelectionKeyboardActions({
    focusActions,
    applySelectedRows,
    clearSelectedRows,
    openContextMenuForRow,
    openRow,
  });
  const { handleTableKeyDown } = createObjectSelectionKeyboardEventHandler({
    activeTab,
    cleanupActions,
    focusedRowId,
    rows,
    selectedIndexAnchor,
    tableRef,
    visibleRows,
    executeKeyboardPlan,
  });

  function rowAtKeyboardFocus(tab: BrowseTabState): ObjectRow | undefined {
    return keyboardFocusRow({
      focusedRowId,
      rows,
      selectedIndexAnchor,
      tab,
      visibleRows,
    });
  }

  function currentKeyboardRowIndex(tab: BrowseTabState): number | undefined {
    return keyboardRowIndex({
      focusedRowId,
      rows,
      selectedIndexAnchor,
      tab,
      visibleRows,
    });
  }

  return { currentKeyboardRowIndex, handleTableKeyDown, rowAtKeyboardFocus };
}

export interface ObjectSelectionKeyboardContext {
  activeTab?: BrowseTabState;
  cleanupActions: ObjectSelectionCleanupActions;
  focusActions: ObjectSelectionFocusActions;
  focusedRowId?: string;
  rows: ObjectRow[];
  selectedIndexAnchor?: number;
  tableRef: RefObject<HTMLDivElement | null>;
  visibleRows: ObjectRow[];
  applySelectedRows(selectedRows: ObjectRow[]): Promise<boolean>;
  clearSelectedRows(): Promise<void>;
  openContextMenuForRow(row: ObjectRow, index: number, x: number, y: number): Promise<void>;
  openRow(row: ObjectRow): Promise<void>;
}

export interface ObjectSelectionKeyboardController {
  currentKeyboardRowIndex(tab: BrowseTabState): number | undefined;
  handleTableKeyDown(event: KeyboardEvent<HTMLElement>): Promise<void>;
  rowAtKeyboardFocus(tab: BrowseTabState): ObjectRow | undefined;
}
