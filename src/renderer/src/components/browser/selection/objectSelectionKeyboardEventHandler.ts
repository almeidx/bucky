import type { KeyboardEvent, RefObject } from "react";
import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import type { ObjectSelectionCleanupActions } from "./objectSelectionControllerTypes.js";
import type { ObjectSelectionKeyboardActions } from "./objectSelectionKeyboardActions.js";
import { objectSelectionKeyboardPlan } from "./objectSelectionKeyboardPlan.js";

export interface ObjectSelectionKeyboardEventHandlerOptions {
  activeTab?: BrowseTabState;
  cleanupActions: ObjectSelectionCleanupActions;
  focusedRowId?: string;
  rows: ObjectRow[];
  selectedIndexAnchor?: number;
  tableRef: RefObject<HTMLDivElement | null>;
  visibleRows: ObjectRow[];
  executeKeyboardPlan: ObjectSelectionKeyboardActions["executeKeyboardPlan"];
}

export function createObjectSelectionKeyboardEventHandler({
  activeTab,
  cleanupActions,
  focusedRowId,
  rows,
  selectedIndexAnchor,
  tableRef,
  visibleRows,
  executeKeyboardPlan,
}: ObjectSelectionKeyboardEventHandlerOptions): {
  handleTableKeyDown(event: KeyboardEvent<HTMLDivElement>): Promise<void>;
} {
  async function handleTableKeyDown(event: KeyboardEvent<HTMLDivElement>): Promise<void> {
    const plan = objectSelectionKeyboardPlan({
      activeTab,
      focusedRowId,
      key: event.key,
      previewOverlayOpen: cleanupActions.isPreviewOverlayOpen(),
      rows,
      selectedIndexAnchor,
      shiftKey: event.shiftKey,
      visibleRows,
    });
    if (plan.preventDefault) {
      event.preventDefault();
    }
    if (plan.stopPropagation) {
      event.stopPropagation();
    }
    if (plan.kind === "open-context-menu") {
      await executeKeyboardPlan(plan, {
        contextMenuPosition: keyboardContextMenuPosition(tableRef),
      });
      return;
    }
    await executeKeyboardPlan(plan);
  }

  return { handleTableKeyDown };
}

export function keyboardContextMenuPosition(tableRef: RefObject<HTMLDivElement | null>): {
  x: number;
  y: number;
} {
  const bounds = tableRef.current?.getBoundingClientRect();
  return {
    x: Math.round((bounds?.left ?? 0) + 24),
    y: Math.round((bounds?.top ?? 0) + 48),
  };
}
