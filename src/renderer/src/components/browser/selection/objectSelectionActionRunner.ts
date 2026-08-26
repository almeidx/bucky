import { createObjectSelectionApplyActions } from "./objectSelectionApplyActions.js";
import { createObjectSelectionClearAction } from "./objectSelectionClearActions.js";
import { createObjectSelectionPointerActions } from "./objectSelectionPointerActions.js";
import type {
  ObjectSelectionActionRunnerOptions,
  ObjectSelectionActions,
} from "./objectSelectionActionTypes.js";
import { createObjectSelectionMutationCoordinator } from "./objectSelectionMutationCoordinator.js";

export type {
  ObjectSelectionActionRunnerOptions,
  PointerSelectionModifiers,
} from "./objectSelectionActionTypes.js";

export function createObjectSelectionActions({
  cleanupActions,
  closeContextMenus,
  focusActions,
  latestActiveTab,
  latestFocusedRowId,
  latestRows,
  latestSelectionAnchorRowId,
  latestVisibleRows,
  loadInspector,
  mutationCoordinator = createObjectSelectionMutationCoordinator(),
  updateViewState,
}: ObjectSelectionActionRunnerOptions): ObjectSelectionActions {
  const applyActions = createObjectSelectionApplyActions({
    cleanupActions,
    latestActiveTab,
    latestRows,
    loadInspector,
    mutationCoordinator,
    updateViewState,
  });
  const pointerActions = createObjectSelectionPointerActions({
    applySelectedRows: applyActions.applySelectedRows,
    applySelectedRowsByIds: applyActions.applySelectedRowsByIds,
    focusActions,
    latestActiveTab,
    latestFocusedRowId,
    latestRows,
    latestSelectionAnchorRowId,
    latestVisibleRows,
    currentSelectionRowIds: applyActions.currentSelectionRowIds,
  });

  return {
    applySelectedRows: applyActions.applySelectedRows,
    applySelectedRowsByIds: applyActions.applySelectedRowsByIds,
    clearSelectedRows: createObjectSelectionClearAction({
      cleanupActions,
      closeContextMenus,
      focusActions,
      latestActiveTab,
      latestFocusedRowId,
      currentSelectionRowIds: applyActions.currentSelectionRowIds,
      latestRows,
      persistSelectedRowIds: applyActions.persistSelectedRowIds,
    }),
    ...pointerActions,
  };
}
