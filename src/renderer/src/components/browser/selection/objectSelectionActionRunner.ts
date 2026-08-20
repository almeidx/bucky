import { createObjectSelectionApplyActions } from "./objectSelectionApplyActions.js";
import { createObjectSelectionClearAction } from "./objectSelectionClearActions.js";
import { createObjectSelectionPointerActions } from "./objectSelectionPointerActions.js";
import type {
  ObjectSelectionActionRunnerOptions,
  ObjectSelectionActions,
} from "./objectSelectionActionTypes.js";

export type {
  ObjectSelectionActionRunnerOptions,
  PointerSelectionModifiers,
} from "./objectSelectionActionTypes.js";

export function createObjectSelectionActions({
  cleanupActions,
  closeContextMenus,
  focusedRowId,
  focusActions,
  latestActiveTab,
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
    applySelectedRows: applyActions.applySelectedRows,
    applySelectedRowsByIds: applyActions.applySelectedRowsByIds,
    focusActions,
    latestActiveTab,
    rows,
    selectedIndexAnchor,
    visibleRows,
  });

  return {
    ...applyActions,
    clearSelectedRows: createObjectSelectionClearAction({
      cleanupActions,
      closeContextMenus,
      focusedRowId,
      focusActions,
      latestActiveTab,
      updateViewState,
    }),
    ...pointerActions,
  };
}
