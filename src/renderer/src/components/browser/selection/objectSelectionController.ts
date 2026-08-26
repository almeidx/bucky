import { createObjectSelectionActions } from "./objectSelectionActionRunner.js";
import { createObjectSelectionContextMenuController } from "./objectSelectionContextMenuController.js";
import { createObjectSelectionKeyboardController } from "./objectSelectionKeyboardController.js";
import type {
  ObjectSelectionController,
  ObjectSelectionControllerOptions,
} from "./objectSelectionControllerTypes.js";

export type {
  ObjectSelectionController,
  ObjectSelectionControllerOptions,
} from "./objectSelectionControllerTypes.js";

export function createObjectSelectionController({
  cleanupActions,
  focusActions,
  latestActiveTab,
  latestFocusedRowId,
  latestNavigationRowId,
  latestRows,
  latestSelectionAnchorRowId,
  latestVisibleRows,
  tableRef,
  closeContextMenus,
  loadInspector,
  mutationCoordinator,
  openRow,
  showContextMenu,
  updateViewState,
}: ObjectSelectionControllerOptions): ObjectSelectionController {
  const actionController = createObjectSelectionActions({
    cleanupActions,
    closeContextMenus,
    focusActions,
    latestActiveTab,
    latestFocusedRowId,
    latestRows,
    latestSelectionAnchorRowId,
    latestVisibleRows,
    loadInspector,
    mutationCoordinator,
    updateViewState,
  });

  const contextMenuController = createObjectSelectionContextMenuController({
    focusActions,
    latestActiveTab,
    latestRows,
    latestVisibleRows,
    applySelectedRows: actionController.applySelectedRows,
    showContextMenu,
  });
  const keyboardController = createObjectSelectionKeyboardController({
    cleanupActions,
    focusActions,
    latestActiveTab,
    latestFocusedRowId,
    latestNavigationRowId,
    latestRows,
    latestSelectionAnchorRowId,
    latestVisibleRows,
    tableRef,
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
