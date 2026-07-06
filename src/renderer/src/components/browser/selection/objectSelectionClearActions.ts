import { tabHasSelection } from "./objectSelectionState.js";
import type {
  ObjectSelectionActions,
  ObjectSelectionActionRunnerOptions,
} from "./objectSelectionActionTypes.js";

export interface ObjectSelectionClearActionOptions {
  activeTab: ObjectSelectionActionRunnerOptions["activeTab"];
  cleanupActions: ObjectSelectionActionRunnerOptions["cleanupActions"];
  closeContextMenus: ObjectSelectionActionRunnerOptions["closeContextMenus"];
  focusedRowId: ObjectSelectionActionRunnerOptions["focusedRowId"];
  focusActions: ObjectSelectionActionRunnerOptions["focusActions"];
  updateViewState: ObjectSelectionActionRunnerOptions["updateViewState"];
}

export function createObjectSelectionClearAction({
  activeTab,
  cleanupActions,
  closeContextMenus,
  focusedRowId,
  focusActions,
  updateViewState,
}: ObjectSelectionClearActionOptions): ObjectSelectionActions["clearSelectedRows"] {
  return async function clearSelectedRows(): Promise<void> {
    const tab = activeTab;
    if (!tab) {
      return;
    }
    if (!tabHasSelection(tab) && !focusedRowId) {
      return;
    }
    if (tabHasSelection(tab)) {
      const updated = await updateViewState(
        { selectedKeys: [], selectedRowIds: [] },
        "Selection clear failed",
      );
      if (!updated) {
        return;
      }
    }
    focusActions.setSelectedIndexAnchor(undefined);
    focusActions.setFocusedRowId(undefined);
    closeContextMenus();
    cleanupActions.clearInspectorDetails();
    cleanupActions.clearPreview();
  };
}
