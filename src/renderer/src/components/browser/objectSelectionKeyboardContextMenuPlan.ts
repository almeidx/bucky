import { currentKeyboardRowIndex } from "./objectSelectionKeyboardFocus.js";
import { noopKeyboardPlan } from "./objectSelectionKeyboardPlanTypes.js";
import type {
  ObjectSelectionKeyboardPlan,
  ObjectSelectionKeyboardPlanOptions,
} from "./objectSelectionKeyboardPlanTypes.js";

export function isKeyboardContextMenuKey(key: string, shiftKey: boolean): boolean {
  return key === "ContextMenu" || (shiftKey && key === "F10");
}

export function objectSelectionContextMenuKeyboardPlan({
  activeTab,
  focusedRowId,
  rows,
  selectedIndexAnchor,
  visibleRows,
}: ObjectSelectionKeyboardPlanOptions): ObjectSelectionKeyboardPlan {
  if (!activeTab || visibleRows.length === 0) {
    return noopKeyboardPlan();
  }
  const index =
    currentKeyboardRowIndex({
      focusedRowId,
      rows,
      selectedIndexAnchor,
      tab: activeTab,
      visibleRows,
    }) ?? 0;
  const row = visibleRows[index];
  return row
    ? { kind: "open-context-menu", index, preventDefault: true, row, stopPropagation: false }
    : noopKeyboardPlan();
}
