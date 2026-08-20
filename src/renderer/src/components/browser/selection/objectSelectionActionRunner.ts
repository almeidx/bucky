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
  focusActions,
  latestActiveTab,
  latestFocusedRowId,
  latestRows,
  latestSelectedIndexAnchor,
  latestVisibleRows,
  loadInspector,
  updateViewState,
}: ObjectSelectionActionRunnerOptions): ObjectSelectionActions {
  const applyActions = createObjectSelectionApplyActions({
    cleanupActions,
    latestRows,
    loadInspector,
    updateViewState,
  });
  const pointerActions = createObjectSelectionPointerActions({
    applySelectedRows: applyActions.applySelectedRows,
    applySelectedRowsByIds: applyActions.applySelectedRowsByIds,
    focusActions,
    latestActiveTab,
    latestRows,
    latestSelectedIndexAnchor,
    latestVisibleRows,
  });

  return {
    ...applyActions,
    clearSelectedRows: createObjectSelectionClearAction({
      cleanupActions,
      closeContextMenus,
      focusActions,
      latestActiveTab,
      latestFocusedRowId,
      updateViewState,
    }),
    ...pointerActions,
  };
}
