import { createObjectSelectionActions } from "./objectSelectionActionRunner.js";
import { createObjectSelectionContextMenuController } from "./objectSelectionContextMenuController.js";
import { createObjectSelectionKeyboardController } from "./objectSelectionKeyboardController.js";
import { useFocusedRowId, useSelectedIndexAnchor } from "../../../state/objectListFocusStore.js";
import type {
  ObjectSelectionController,
  ObjectSelectionControllerOptions,
} from "./objectSelectionControllerTypes.js";

export type {
  ObjectSelectionController,
  ObjectSelectionControllerOptions,
} from "./objectSelectionControllerTypes.js";

export function useObjectSelectionController({
  activeTab,
  cleanupActions,
  focusActions,
  rows,
  tableRef,
  visibleRows,
  closeContextMenus,
  loadInspector,
  openRow,
  showContextMenu,
  updateViewState,
}: ObjectSelectionControllerOptions): ObjectSelectionController {
  const focusedRowId = useFocusedRowId();
  const selectedIndexAnchor = useSelectedIndexAnchor();

  const actionController = createObjectSelectionActions({
    activeTab,
    cleanupActions,
    closeContextMenus,
    focusedRowId,
    focusActions,
    loadInspector,
    rows,
    selectedIndexAnchor,
    updateViewState,
    visibleRows,
  });

  const contextMenuController = createObjectSelectionContextMenuController({
    activeTab,
    focusActions,
    rows,
    visibleRows,
    applySelectedRows: actionController.applySelectedRows,
    showContextMenu,
  });
  const keyboardController = createObjectSelectionKeyboardController({
    activeTab,
    cleanupActions,
    focusActions,
    focusedRowId,
    rows,
    selectedIndexAnchor,
    tableRef,
    visibleRows,
    applySelectedRows: actionController.applySelectedRows,
    clearSelectedRows: actionController.clearSelectedRows,
    openContextMenuForRow: contextMenuController.openContextMenuForRow,
    openRow,
  });

  return {
    applySelectedRows: actionController.applySelectedRows,
    applySelectedRowsByIds: actionController.applySelectedRowsByIds,
    clearSelectedRows: actionController.clearSelectedRows,
    currentKeyboardRowIndex: keyboardController.currentKeyboardRowIndex,
    handleTableKeyDown: keyboardController.handleTableKeyDown,
    openContextMenuForRow: contextMenuController.openContextMenuForRow,
    openRowContextMenu: contextMenuController.openRowContextMenu,
    rowAtKeyboardFocus: keyboardController.rowAtKeyboardFocus,
    selectAllLoaded: actionController.selectAllLoaded,
    selectRow: (row, index, event) =>
      actionController.selectRow(row, index, {
        shiftKey: event.shiftKey,
        toggleKey: event.ctrlKey || event.metaKey,
      }),
  };
}
