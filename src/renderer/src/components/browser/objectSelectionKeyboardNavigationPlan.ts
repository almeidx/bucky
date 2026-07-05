import { currentKeyboardRowIndex } from "./objectSelectionKeyboardFocus.js";
import { noopKeyboardPlan } from "./objectSelectionKeyboardPlanTypes.js";
import { clampedVisibleRowIndex, rowRange, validRowIndex } from "./objectSelectionRowRange.js";
import type {
  ObjectSelectionKeyboardPlan,
  ObjectSelectionKeyboardPlanOptions,
} from "./objectSelectionKeyboardPlanTypes.js";

export function isKeyboardNavigationKey(key: string): boolean {
  return key === "ArrowDown" || key === "ArrowUp";
}

export function objectSelectionNavigationKeyboardPlan({
  activeTab,
  focusedRowId,
  key,
  rows,
  selectedIndexAnchor,
  shiftKey,
  visibleRows,
}: ObjectSelectionKeyboardPlanOptions): ObjectSelectionKeyboardPlan {
  if (!activeTab || visibleRows.length === 0 || !isKeyboardNavigationKey(key)) {
    return noopKeyboardPlan();
  }
  const direction = key === "ArrowDown" ? 1 : -1;
  const currentIndex = currentKeyboardRowIndex({
    focusedRowId,
    rows,
    selectedIndexAnchor,
    tab: activeTab,
    visibleRows,
  });
  const baseIndex = currentIndex ?? (direction > 0 ? -1 : visibleRows.length);
  const nextIndex = clampedVisibleRowIndex(baseIndex + direction, visibleRows);
  const nextRow = visibleRows[nextIndex];
  if (!nextRow) {
    return noopKeyboardPlan();
  }
  const anchor = shiftKey
    ? validRowIndex(selectedIndexAnchor, visibleRows)
      ? selectedIndexAnchor
      : (currentIndex ?? nextIndex)
    : nextIndex;
  return {
    focusedRow: nextRow,
    kind: "select-rows",
    preventDefault: true,
    selectedIndexAnchor: anchor,
    selectedRows: shiftKey ? rowRange(visibleRows, anchor, nextIndex) : [nextRow],
    stopPropagation: false,
  };
}
