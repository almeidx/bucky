import type { KeyboardEvent, RefObject } from "react";
import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { objectRowElementId } from "../object-table/objectTableRowPresentationModel.js";
import { OBJECT_TABLE_ESTIMATED_ROW_HEIGHT } from "../object-table/objectTableVirtualLayout.js";
import type { ObjectSelectionCleanupActions } from "./objectSelectionControllerTypes.js";
import type { ObjectSelectionKeyboardActions } from "./objectSelectionKeyboardActions.js";
import { objectSelectionKeyboardPlan } from "./objectSelectionKeyboardPlan.js";

const DEFAULT_OBJECT_SELECTION_PAGE_SIZE = 10;

export interface ObjectSelectionKeyboardEventHandlerOptions {
  cleanupActions: ObjectSelectionCleanupActions;
  latestActiveTab(): BrowseTabState | undefined;
  latestFocusedRowId(): string | undefined;
  latestRows(): ObjectRow[];
  latestSelectedIndexAnchor(): number | undefined;
  latestVisibleRows(): ObjectRow[];
  tableRef: RefObject<HTMLDivElement | null>;
  executeKeyboardPlan: ObjectSelectionKeyboardActions["executeKeyboardPlan"];
}

export function createObjectSelectionKeyboardEventHandler({
  cleanupActions,
  latestActiveTab,
  latestFocusedRowId,
  latestRows,
  latestSelectedIndexAnchor,
  latestVisibleRows,
  tableRef,
  executeKeyboardPlan,
}: ObjectSelectionKeyboardEventHandlerOptions): {
  handleTableKeyDown(event: KeyboardEvent<HTMLElement>): Promise<void>;
} {
  async function handleTableKeyDown(event: KeyboardEvent<HTMLElement>): Promise<void> {
    const plan = objectSelectionKeyboardPlan({
      activeTab: latestActiveTab(),
      focusedRowId: latestFocusedRowId(),
      key: event.key,
      pageSize: objectSelectionKeyboardPageSize(tableRef),
      previewOverlayOpen: cleanupActions.isPreviewOverlayOpen(),
      rows: latestRows(),
      selectedIndexAnchor: latestSelectedIndexAnchor(),
      shiftKey: event.shiftKey,
      visibleRows: latestVisibleRows(),
    });
    if (plan.preventDefault) {
      event.preventDefault();
    }
    if (plan.stopPropagation) {
      event.stopPropagation();
    }
    if (plan.kind === "open-context-menu") {
      const position = keyboardContextMenuPosition(tableRef);
      if (dispatchKeyboardContextMenu(plan.row, position)) {
        return;
      }
      await executeKeyboardPlan(plan, {
        contextMenuPosition: position,
      });
      return;
    }
    await executeKeyboardPlan(plan);
  }

  return { handleTableKeyDown };
}

export function objectSelectionKeyboardPageSize(
  tableRef: RefObject<HTMLDivElement | null>,
): number {
  const viewportHeight = tableRef.current?.clientHeight ?? 0;
  if (viewportHeight <= 0) {
    return DEFAULT_OBJECT_SELECTION_PAGE_SIZE;
  }
  const estimatedRowsIncludingHeader = Math.floor(
    viewportHeight / OBJECT_TABLE_ESTIMATED_ROW_HEIGHT,
  );
  return Math.max(1, estimatedRowsIncludingHeader - 1);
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

export function dispatchKeyboardContextMenu(
  row: ObjectRow,
  position: { x: number; y: number },
): boolean {
  if (typeof document === "undefined") {
    return false;
  }
  const trigger = document.getElementById(objectRowElementId(row.id));
  if (!trigger) {
    return false;
  }
  trigger.dispatchEvent(
    new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: position.x,
      clientY: position.y,
    }),
  );
  return true;
}
