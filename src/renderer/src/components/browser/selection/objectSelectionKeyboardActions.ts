import type { ObjectRow } from "../../../../../shared/types.js";
import type { ObjectSelectionFocusActions } from "./objectSelectionControllerTypes.js";
import type { ObjectSelectionKeyboardPlan } from "./objectSelectionKeyboardPlan.js";

export interface ObjectSelectionKeyboardActionsOptions {
  focusActions: ObjectSelectionFocusActions;
  applySelectedRows(selectedRows: ObjectRow[]): Promise<boolean>;
  clearSelectedRows(): Promise<void>;
  openContextMenuForRow(row: ObjectRow, index: number, x: number, y: number): Promise<void>;
  openRow(row: ObjectRow): Promise<void>;
}

export interface ObjectSelectionKeyboardActions {
  executeKeyboardPlan(
    plan: ObjectSelectionKeyboardPlan,
    options?: ObjectSelectionKeyboardPlanExecutionOptions,
  ): Promise<void>;
}

export interface ObjectSelectionKeyboardPlanExecutionOptions {
  contextMenuPosition?: {
    x: number;
    y: number;
  };
}

export function createObjectSelectionKeyboardActions({
  focusActions,
  applySelectedRows,
  clearSelectedRows,
  openContextMenuForRow,
  openRow,
}: ObjectSelectionKeyboardActionsOptions): ObjectSelectionKeyboardActions {
  async function executeKeyboardPlan(
    plan: ObjectSelectionKeyboardPlan,
    options: ObjectSelectionKeyboardPlanExecutionOptions = {},
  ): Promise<void> {
    if (plan.kind === "clear-selection") {
      await clearSelectedRows();
      return;
    }
    if (plan.kind === "open-context-menu") {
      const position = options.contextMenuPosition ?? { x: 24, y: 48 };
      await openContextMenuForRow(plan.row, plan.index, position.x, position.y);
      return;
    }
    if (plan.kind === "select-rows") {
      focusActions.setFocusedRowId(plan.focusedRow.id);
      focusActions.setSelectionAnchorRowId(plan.selectionAnchorRowId);
      await applySelectedRows(plan.selectedRows);
      return;
    }
    if (plan.kind === "open-row") {
      await openRow(plan.row);
    }
  }

  return { executeKeyboardPlan };
}
