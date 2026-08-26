import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";

export type ObjectSelectionKeyboardPlan =
  | { kind: "noop"; preventDefault: false; stopPropagation: false }
  | { kind: "clear-selection"; preventDefault: true; stopPropagation: true }
  | {
      kind: "open-context-menu";
      index: number;
      preventDefault: true;
      row: ObjectRow;
      stopPropagation: false;
    }
  | {
      focusedRow: ObjectRow;
      kind: "select-rows";
      preventDefault: true;
      selectionAnchorRowId: string;
      selectedRows: ObjectRow[];
      stopPropagation: false;
    }
  | {
      kind: "open-row";
      preventDefault: true;
      row: ObjectRow;
      stopPropagation: false;
    };

export interface ObjectSelectionKeyboardPlanOptions {
  activeTab?: BrowseTabState;
  focusedRowId?: string;
  key: string;
  navigationRowId?: string;
  pageSize: number;
  previewOverlayOpen: boolean;
  rows: ObjectRow[];
  selectionAnchorRowId?: string;
  shiftKey: boolean;
  visibleRows: ObjectRow[];
}

export function noopKeyboardPlan(): ObjectSelectionKeyboardPlan {
  return { kind: "noop", preventDefault: false, stopPropagation: false };
}
