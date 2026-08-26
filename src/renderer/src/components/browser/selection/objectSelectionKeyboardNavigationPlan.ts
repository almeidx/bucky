import { objectSelectionNavigationRowId } from "./objectSelectionKeyboardFocus.js";
import { noopKeyboardPlan } from "./objectSelectionKeyboardPlanTypes.js";
import { clampedVisibleRowIndex, rowRange, validRowIndex } from "./objectSelectionRowRange.js";
import type {
  ObjectSelectionKeyboardPlan,
  ObjectSelectionKeyboardPlanOptions,
} from "./objectSelectionKeyboardPlanTypes.js";

export function isKeyboardNavigationKey(key: string): boolean {
  return ["ArrowDown", "ArrowUp", "End", "Home", "PageDown", "PageUp"].includes(key);
}

export function objectSelectionNavigationKeyboardPlan({
  activeTab,
  focusedRowId,
  key,
  navigationRowId,
  pageSize,
  selectionAnchorRowId,
  shiftKey,
  visibleRows,
}: ObjectSelectionKeyboardPlanOptions): ObjectSelectionKeyboardPlan {
  if (!activeTab || visibleRows.length === 0 || !isKeyboardNavigationKey(key)) {
    return noopKeyboardPlan();
  }
  const resolvedNavigationRowId = objectSelectionNavigationRowId({
    focusedRowId: navigationRowId ?? focusedRowId,
    visibleRows,
  });
  const currentIndex = resolvedNavigationRowId
    ? visibleRows.findIndex((row) => row.id === resolvedNavigationRowId)
    : undefined;
  const nextIndex = keyboardNavigationTargetIndex({
    currentIndex,
    key,
    pageSize,
    visibleRows,
  });
  const nextRow = visibleRows[nextIndex];
  if (!nextRow) {
    return noopKeyboardPlan();
  }
  const storedAnchorIndex = selectionAnchorRowId
    ? visibleRows.findIndex((row) => row.id === selectionAnchorRowId)
    : -1;
  const anchor =
    shiftKey && validRowIndex(storedAnchorIndex, visibleRows)
      ? storedAnchorIndex
      : (currentIndex ?? nextIndex);
  const anchorRow = visibleRows[shiftKey ? anchor : nextIndex];
  if (!anchorRow) {
    return noopKeyboardPlan();
  }
  return {
    focusedRow: nextRow,
    kind: "select-rows",
    preventDefault: true,
    selectionAnchorRowId: anchorRow.id,
    selectedRows: shiftKey ? rowRange(visibleRows, anchor, nextIndex) : [nextRow],
    stopPropagation: false,
  };
}

function keyboardNavigationTargetIndex({
  currentIndex,
  key,
  pageSize,
  visibleRows,
}: {
  currentIndex?: number;
  key: string;
  pageSize: number;
  visibleRows: ObjectSelectionKeyboardPlanOptions["visibleRows"];
}): number {
  const lastIndex = visibleRows.length - 1;
  const pageStep = Math.max(1, Math.floor(pageSize));

  if (key === "Home") {
    return 0;
  }
  if (key === "End") {
    return lastIndex;
  }
  if (key === "PageDown") {
    return clampedVisibleRowIndex(
      currentIndex === undefined ? 0 : currentIndex + pageStep,
      visibleRows,
    );
  }
  if (key === "PageUp") {
    return clampedVisibleRowIndex(
      currentIndex === undefined ? lastIndex : currentIndex - pageStep,
      visibleRows,
    );
  }

  const direction = key === "ArrowDown" ? 1 : -1;
  const baseIndex = currentIndex ?? (direction > 0 ? -1 : visibleRows.length);
  return clampedVisibleRowIndex(baseIndex + direction, visibleRows);
}
