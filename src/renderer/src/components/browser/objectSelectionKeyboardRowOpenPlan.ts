import { rowAtKeyboardFocus } from "./objectSelectionKeyboardFocus.js";
import { noopKeyboardPlan } from "./objectSelectionKeyboardPlanTypes.js";
import type {
  ObjectSelectionKeyboardPlan,
  ObjectSelectionKeyboardPlanOptions,
} from "./objectSelectionKeyboardPlanTypes.js";

export function objectSelectionRowOpenKeyboardPlan({
  activeTab,
  focusedRowId,
  rows,
  selectedIndexAnchor,
  visibleRows,
}: ObjectSelectionKeyboardPlanOptions): ObjectSelectionKeyboardPlan {
  if (!activeTab || visibleRows.length === 0) {
    return noopKeyboardPlan();
  }
  const row = rowAtKeyboardFocus({
    focusedRowId,
    rows,
    selectedIndexAnchor,
    tab: activeTab,
    visibleRows,
  });
  return row
    ? { kind: "open-row", preventDefault: true, row, stopPropagation: false }
    : noopKeyboardPlan();
}
