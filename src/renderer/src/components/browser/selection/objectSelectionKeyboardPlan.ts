import { currentKeyboardRowIndex, rowAtKeyboardFocus } from "./objectSelectionKeyboardFocus.js";
import {
  isKeyboardNavigationKey,
  objectSelectionNavigationKeyboardPlan,
} from "./objectSelectionKeyboardNavigationPlan.js";
import {
  noopKeyboardPlan,
  type ObjectSelectionKeyboardPlan,
  type ObjectSelectionKeyboardPlanOptions,
} from "./objectSelectionKeyboardPlanTypes.js";
export type {
  ObjectSelectionKeyboardPlan,
  ObjectSelectionKeyboardPlanOptions,
} from "./objectSelectionKeyboardPlanTypes.js";

export function isObjectSelectionKeyboardKey(key: string, shiftKey: boolean): boolean {
  return (
    key === "Escape" ||
    key === "Enter" ||
    isKeyboardContextMenuKey(key, shiftKey) ||
    isKeyboardNavigationKey(key)
  );
}

export function objectSelectionKeyboardPlan({
  activeTab,
  focusedRowId,
  key,
  navigationRowId,
  pageSize,
  previewOverlayOpen,
  rows,
  selectionAnchorRowId,
  shiftKey,
  visibleRows,
}: ObjectSelectionKeyboardPlanOptions): ObjectSelectionKeyboardPlan {
  if (previewOverlayOpen) {
    return noopKeyboardPlan();
  }
  if (key === "Escape") {
    return { kind: "clear-selection", preventDefault: true, stopPropagation: true };
  }
  const options = {
    activeTab,
    focusedRowId,
    key,
    navigationRowId,
    pageSize,
    previewOverlayOpen,
    rows,
    selectionAnchorRowId,
    shiftKey,
    visibleRows,
  };
  if (isKeyboardContextMenuKey(key, shiftKey)) {
    return objectSelectionContextMenuKeyboardPlan(options);
  }
  if (isKeyboardNavigationKey(key)) {
    return objectSelectionNavigationKeyboardPlan(options);
  }
  if (key === "Enter") {
    return objectSelectionRowOpenKeyboardPlan(options);
  }
  return noopKeyboardPlan();
}

export function isKeyboardContextMenuKey(key: string, shiftKey: boolean): boolean {
  return key === "ContextMenu" || (shiftKey && key === "F10");
}

export function objectSelectionContextMenuKeyboardPlan({
  activeTab,
  focusedRowId,
  rows,
  selectionAnchorRowId,
  visibleRows,
}: ObjectSelectionKeyboardPlanOptions): ObjectSelectionKeyboardPlan {
  if (!activeTab || visibleRows.length === 0) {
    return noopKeyboardPlan();
  }
  const index =
    currentKeyboardRowIndex({
      focusedRowId,
      rows,
      selectionAnchorRowId,
      tab: activeTab,
      visibleRows,
    }) ?? 0;
  const row = visibleRows[index];
  return row
    ? { kind: "open-context-menu", index, preventDefault: true, row, stopPropagation: false }
    : noopKeyboardPlan();
}

export function objectSelectionRowOpenKeyboardPlan({
  activeTab,
  focusedRowId,
  rows,
  selectionAnchorRowId,
  visibleRows,
}: ObjectSelectionKeyboardPlanOptions): ObjectSelectionKeyboardPlan {
  if (!activeTab || visibleRows.length === 0) {
    return noopKeyboardPlan();
  }
  const row = rowAtKeyboardFocus({
    focusedRowId,
    rows,
    selectionAnchorRowId,
    tab: activeTab,
    visibleRows,
  });
  return row
    ? { kind: "open-row", preventDefault: true, row, stopPropagation: false }
    : noopKeyboardPlan();
}
