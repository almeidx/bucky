import { createObjectSelectionApplyActions } from "./objectSelectionApplyActions.js";
import { createObjectSelectionClearAction } from "./objectSelectionClearActions.js";
import { createObjectSelectionPointerActions } from "./objectSelectionPointerActions.js";
import type {
  ObjectSelectionActionRunnerOptions,
  ObjectSelectionActions,
} from "./objectSelectionActionTypes.js";

export type {
  ObjectSelectionActionRunnerOptions,
  ObjectSelectionActions,
  PointerSelectionModifiers,
} from "./objectSelectionActionTypes.js";

export function createObjectSelectionActions({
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
}: ObjectSelectionActionRunnerOptions): ObjectSelectionActions {
  const applyActions = createObjectSelectionApplyActions({
    cleanupActions,
    loadInspector,
    rows,
    updateViewState,
  });
  const pointerActions = createObjectSelectionPointerActions({
    activeTab,
    applySelectedRows: applyActions.applySelectedRows,
    applySelectedRowsByIds: applyActions.applySelectedRowsByIds,
    focusActions,
    rows,
    selectedIndexAnchor,
    visibleRows,
  });

  return {
    ...applyActions,
    clearSelectedRows: createObjectSelectionClearAction({
      activeTab,
      cleanupActions,
      closeContextMenus,
      focusedRowId,
      focusActions,
      updateViewState,
    }),
    ...pointerActions,
  };
}
