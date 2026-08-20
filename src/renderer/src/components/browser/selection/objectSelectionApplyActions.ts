import type { ObjectRow } from "../../../../../shared/types.js";
import { selectedRowsForIds, selectionPatchForRowIds } from "./objectSelectionState.js";
import type {
  ObjectSelectionActions,
  ObjectSelectionActionRunnerOptions,
} from "./objectSelectionActionTypes.js";

export interface ObjectSelectionApplyActionOptions {
  cleanupActions: ObjectSelectionActionRunnerOptions["cleanupActions"];
  latestRows: ObjectSelectionActionRunnerOptions["latestRows"];
  loadInspector: ObjectSelectionActionRunnerOptions["loadInspector"];
  updateViewState: ObjectSelectionActionRunnerOptions["updateViewState"];
}

export function createObjectSelectionApplyActions({
  cleanupActions,
  latestRows,
  loadInspector,
  updateViewState,
}: ObjectSelectionApplyActionOptions): Pick<
  ObjectSelectionActions,
  "applySelectedRows" | "applySelectedRowsByIds"
> {
  async function applySelectedRowsByIds(rowIds: string[]): Promise<boolean> {
    const rows = latestRows();
    const patch = selectionPatchForRowIds(rows, rowIds);
    const nextSelection = selectedRowsForIds(rows, patch.selectedRowIds);
    const updated = await updateViewState(patch, "Selection update failed");
    if (!updated) {
      return false;
    }
    const singleSelection = nextSelection.length === 1 ? nextSelection[0] : undefined;
    if (singleSelection && singleSelection.type !== "prefix") {
      void loadInspector(singleSelection.key);
    } else {
      cleanupActions.clearInspectorDetails();
      cleanupActions.clearPreview();
    }
    return true;
  }

  async function applySelectedRows(selectedRows: ObjectRow[]): Promise<boolean> {
    return applySelectedRowsByIds(selectedRows.map((row) => row.id));
  }

  return {
    applySelectedRows,
    applySelectedRowsByIds,
  };
}
