import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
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
  currentSelectionRowIds(tab: BrowseTabState, rows: ObjectRow[]): string[];
  latestRows: ObjectSelectionActionRunnerOptions["latestRows"];
  persistSelectedRowIds(
    rowIds: string[],
    failureLabel: string,
  ): Promise<{ isLatest: boolean; updated: boolean }>;
}

export function createObjectSelectionClearAction({
  cleanupActions,
  closeContextMenus,
  focusActions,
  latestActiveTab,
  latestFocusedRowId,
  currentSelectionRowIds,
  latestRows,
  persistSelectedRowIds,
}: ObjectSelectionClearActionOptions): ObjectSelectionActions["clearSelectedRows"] {
  return async function clearSelectedRows(): Promise<void> {
    const tab = latestActiveTab();
    if (!tab) {
      return;
    }
    const hasSelectionIntent = currentSelectionRowIds(tab, latestRows()).length > 0;
    if (!tabHasSelection(tab) && !hasSelectionIntent && !latestFocusedRowId()) {
      return;
    }
    const persistedClear = tabHasSelection(tab) || hasSelectionIntent;
    if (persistedClear) {
      const result = await persistSelectedRowIds([], "Selection clear failed");
      if (!result.updated || !result.isLatest) {
        return;
      }
    }
    focusActions.setSelectionAnchorRowId(undefined);
    focusActions.setFocusedRowId(undefined);
    closeContextMenus();
    if (!persistedClear) {
      cleanupActions.clearInspectorDetails();
      cleanupActions.clearPreview();
    }
  };
}
