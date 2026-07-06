import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import {
  currentKeyboardRowIndex as keyboardRowIndex,
  rowAtKeyboardFocus as keyboardFocusRow,
} from "./objectSelectionKeyboardFocus.js";
import { createObjectSelectionKeyboardActions } from "./objectSelectionKeyboardActions.js";
import type {
  ObjectSelectionKeyboardContext,
  ObjectSelectionKeyboardController,
} from "./objectSelectionKeyboardControllerTypes.js";
import { createObjectSelectionKeyboardEventHandler } from "./objectSelectionKeyboardEventHandler.js";

export type {
  ObjectSelectionKeyboardContext,
  ObjectSelectionKeyboardController,
} from "./objectSelectionKeyboardControllerTypes.js";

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
