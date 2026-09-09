import type { KeyboardEvent, RefObject } from "react";
import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import { objectRowElementId } from "../object-table/objectTableRowPresentationModel.js";
import type { ObjectSelectionCleanupActions } from "./objectSelectionControllerTypes.js";
import type { ObjectSelectionKeyboardActions } from "./objectSelectionKeyboardActions.js";
import {
  isObjectSelectionKeyboardKey,
  objectSelectionKeyboardPlan,
} from "./objectSelectionKeyboardPlan.js";

const DEFAULT_OBJECT_SELECTION_PAGE_SIZE = 10;

export interface ObjectSelectionKeyboardEventHandlerOptions {
  cleanupActions: ObjectSelectionCleanupActions;
  latestActiveTab(): BrowseTabState | undefined;
  latestFocusedRowId(): string | undefined;
  latestNavigationRowId(): string | undefined;
  latestRows(): ObjectRow[];
  latestSelectionAnchorRowId(): string | undefined;
  latestVisibleRows(): ObjectRow[];
  tableRef: RefObject<HTMLDivElement | null>;
  executeKeyboardPlan: ObjectSelectionKeyboardActions["executeKeyboardPlan"];
}

export function createObjectSelectionKeyboardEventHandler({
  cleanupActions,
  latestActiveTab,
  latestFocusedRowId,
  latestNavigationRowId,
  latestRows,
  latestSelectionAnchorRowId,
  latestVisibleRows,
  tableRef,
  executeKeyboardPlan,
}: ObjectSelectionKeyboardEventHandlerOptions): {
  handleTableKeyDown(event: KeyboardEvent<HTMLElement>): Promise<void>;
} {
  async function handleTableKeyDown(event: KeyboardEvent<HTMLElement>): Promise<void> {
    if (
      !isObjectSelectionKeyboardKey(event.key, event.shiftKey) ||
      cleanupActions.isPreviewOverlayOpen()
    ) {
      return;
    }
    const plan = objectSelectionKeyboardPlan({
      activeTab: latestActiveTab(),
      focusedRowId: latestFocusedRowId(),
      key: event.key,
      navigationRowId: latestNavigationRowId(),
      pageSize:
        event.key === "PageDown" || event.key === "PageUp"
          ? objectSelectionKeyboardPageSize(tableRef)
          : DEFAULT_OBJECT_SELECTION_PAGE_SIZE,
      previewOverlayOpen: false,
      rows: latestRows(),
      selectionAnchorRowId: latestSelectionAnchorRowId(),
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
  const table = tableRef.current;
  if (!table || typeof table.querySelector !== "function") {
    return DEFAULT_OBJECT_SELECTION_PAGE_SIZE;
  }
  const sortSurface = table.firstElementChild;
  const renderedRows = Array.from(
    table.querySelectorAll<HTMLTableRowElement>(".object-table-grid tbody tr[data-index]"),
  );
  const rowHeights = renderedRows
    .map((row) => row.getBoundingClientRect().height)
    .filter((height) => height > 0);
  const sortSurfaceHeight = sortSurface?.getBoundingClientRect().height ?? 0;
  const dataViewportHeight = table.clientHeight - sortSurfaceHeight;
  if (dataViewportHeight <= 0 || rowHeights.length === 0) {
    return DEFAULT_OBJECT_SELECTION_PAGE_SIZE;
  }
  const averageRowHeight = rowHeights.reduce((sum, height) => sum + height, 0) / rowHeights.length;
  return Math.max(1, Math.floor(dataViewportHeight / averageRowHeight));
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
