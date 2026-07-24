import {
  isKeyboardContextMenuKey,
  objectSelectionContextMenuKeyboardPlan,
} from "./objectSelectionKeyboardContextMenuPlan.js";
import {
  isKeyboardNavigationKey,
  objectSelectionNavigationKeyboardPlan,
} from "./objectSelectionKeyboardNavigationPlan.js";
import {
  noopKeyboardPlan,
  type ObjectSelectionKeyboardPlan,
  type ObjectSelectionKeyboardPlanOptions,
} from "./objectSelectionKeyboardPlanTypes.js";
import { objectSelectionRowOpenKeyboardPlan } from "./objectSelectionKeyboardRowOpenPlan.js";

export type {
  ObjectSelectionKeyboardPlan,
  ObjectSelectionKeyboardPlanOptions,
} from "./objectSelectionKeyboardPlanTypes.js";

export function objectSelectionKeyboardPlan({
  activeTab,
  focusedRowId,
  key,
  pageSize,
  previewOverlayOpen,
  rows,
  selectedIndexAnchor,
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
    pageSize,
    previewOverlayOpen,
    rows,
    selectedIndexAnchor,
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
