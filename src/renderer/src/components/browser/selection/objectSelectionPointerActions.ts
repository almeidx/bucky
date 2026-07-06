import type { ObjectRow } from "../../../../../shared/types.js";
import { pointerSelectionRowIds } from "./objectSelectionPointer.js";
import type {
  ObjectSelectionActions,
  ObjectSelectionActionRunnerOptions,
  PointerSelectionModifiers,
} from "./objectSelectionActionTypes.js";

export interface ObjectSelectionPointerActionOptions {
  activeTab: ObjectSelectionActionRunnerOptions["activeTab"];
  applySelectedRows: ObjectSelectionActions["applySelectedRows"];
  applySelectedRowsByIds: ObjectSelectionActions["applySelectedRowsByIds"];
  focusActions: ObjectSelectionActionRunnerOptions["focusActions"];
  rows: ObjectRow[];
  selectedIndexAnchor: ObjectSelectionActionRunnerOptions["selectedIndexAnchor"];
  visibleRows: ObjectRow[];
}

export function createObjectSelectionPointerActions({
  activeTab,
  applySelectedRows,
  applySelectedRowsByIds,
  focusActions,
  rows,
  selectedIndexAnchor,
  visibleRows,
}: ObjectSelectionPointerActionOptions): Pick<
  ObjectSelectionActions,
  "selectAllLoaded" | "selectRow"
> {
  async function selectRow(
    row: ObjectRow,
    index: number,
    modifiers: PointerSelectionModifiers,
  ): Promise<void> {
    const tab = activeTab;
    if (!tab) {
      return;
    }
    focusActions.setFocusedRowId(row.id);
    const nextRowIds = pointerSelectionRowIds({
      index,
      rows,
      row,
      selectedIndexAnchor,
      shiftKey: modifiers.shiftKey,
      toggleKey: modifiers.toggleKey,
      tab,
      visibleRows,
    });
    if (modifiers.toggleKey) {
      focusActions.setSelectedIndexAnchor(index);
    } else if (!modifiers.shiftKey || selectedIndexAnchor === undefined) {
      focusActions.setSelectedIndexAnchor(index);
    }
    await applySelectedRowsByIds(nextRowIds);
  }

  async function selectAllLoaded(): Promise<void> {
    const tab = activeTab;
    if (!tab || visibleRows.length === 0) {
      return;
    }
    focusActions.setSelectedIndexAnchor(0);
    focusActions.setFocusedRowId(visibleRows[0]?.id);
    await applySelectedRows(visibleRows);
  }

  return {
    selectAllLoaded,
    selectRow,
  };
}
