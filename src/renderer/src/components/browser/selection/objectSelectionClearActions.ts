import { tabHasSelection } from "./objectSelectionState.js";
import type {
  ObjectSelectionActions,
  ObjectSelectionActionRunnerOptions,
} from "./objectSelectionActionTypes.js";

export interface ObjectSelectionClearActionOptions {
  cleanupActions: ObjectSelectionActionRunnerOptions["cleanupActions"];
  closeContextMenus: ObjectSelectionActionRunnerOptions["closeContextMenus"];
  focusedRowId: ObjectSelectionActionRunnerOptions["focusedRowId"];
  focusActions: ObjectSelectionActionRunnerOptions["focusActions"];
  latestActiveTab: ObjectSelectionActionRunnerOptions["latestActiveTab"];
  updateViewState: ObjectSelectionActionRunnerOptions["updateViewState"];
}

export function createObjectSelectionClearAction({
  cleanupActions,
  closeContextMenus,
  focusedRowId,
  focusActions,
  latestActiveTab,
  updateViewState,
}: ObjectSelectionClearActionOptions): ObjectSelectionActions["clearSelectedRows"] {
  return async function clearSelectedRows(): Promise<void> {
    const tab = latestActiveTab();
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
