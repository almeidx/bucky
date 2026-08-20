import { tabHasSelection } from "./objectSelectionState.js";
import type {
  ObjectSelectionActions,
  ObjectSelectionActionRunnerOptions,
} from "./objectSelectionActionTypes.js";

export interface ObjectSelectionClearActionOptions {
  cleanupActions: ObjectSelectionActionRunnerOptions["cleanupActions"];
  closeContextMenus: ObjectSelectionActionRunnerOptions["closeContextMenus"];
  focusActions: ObjectSelectionActionRunnerOptions["focusActions"];
  latestActiveTab: ObjectSelectionActionRunnerOptions["latestActiveTab"];
  latestFocusedRowId: ObjectSelectionActionRunnerOptions["latestFocusedRowId"];
  updateViewState: ObjectSelectionActionRunnerOptions["updateViewState"];
}

export function createObjectSelectionClearAction({
  cleanupActions,
  closeContextMenus,
  focusActions,
  latestActiveTab,
  latestFocusedRowId,
  updateViewState,
}: ObjectSelectionClearActionOptions): ObjectSelectionActions["clearSelectedRows"] {
  return async function clearSelectedRows(): Promise<void> {
    const tab = latestActiveTab();
    if (!tab) {
      return;
    }
    if (!tabHasSelection(tab) && !latestFocusedRowId()) {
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
