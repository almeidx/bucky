import type { KeyboardEvent, RefObject } from "react";
import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import type {
  ObjectSelectionCleanupActions,
  ObjectSelectionFocusActions,
} from "./objectSelectionControllerTypes.js";
import { createObjectSelectionKeyboardActions } from "./objectSelectionKeyboardActions.js";
import { createObjectSelectionKeyboardEventHandler } from "./objectSelectionKeyboardEventHandler.js";
import {
  currentKeyboardRowIndex as keyboardRowIndex,
  rowAtKeyboardFocus as keyboardFocusRow,
} from "./objectSelectionKeyboardFocus.js";

export function createObjectSelectionKeyboardController({
  cleanupActions,
  focusActions,
  latestActiveTab,
  latestFocusedRowId,
  latestNavigationRowId,
  latestRows,
  latestSelectionAnchorRowId,
  latestVisibleRows,
  tableRef,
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
    cleanupActions,
    latestActiveTab,
    latestFocusedRowId,
    latestNavigationRowId,
    latestRows,
    latestSelectionAnchorRowId,
    latestVisibleRows,
    tableRef,
    executeKeyboardPlan,
  });

  function keyboardFocusInputs() {
    return {
      focusedRowId: latestFocusedRowId(),
      rows: latestRows(),
      selectionAnchorRowId: latestSelectionAnchorRowId(),
      visibleRows: latestVisibleRows(),
    };
  }

  function rowAtKeyboardFocus(tab: BrowseTabState): ObjectRow | undefined {
    return keyboardFocusRow({ ...keyboardFocusInputs(), tab });
  }

  function currentKeyboardRowIndex(tab: BrowseTabState): number | undefined {
    return keyboardRowIndex({ ...keyboardFocusInputs(), tab });
  }

  return { currentKeyboardRowIndex, handleTableKeyDown, rowAtKeyboardFocus };
}

export interface ObjectSelectionKeyboardContext {
  cleanupActions: ObjectSelectionCleanupActions;
  focusActions: ObjectSelectionFocusActions;
  latestActiveTab(): BrowseTabState | undefined;
  latestFocusedRowId(): string | undefined;
  latestNavigationRowId(): string | undefined;
  latestRows(): ObjectRow[];
  latestSelectionAnchorRowId(): string | undefined;
  latestVisibleRows(): ObjectRow[];
  tableRef: RefObject<HTMLDivElement | null>;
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
