import type { KeyboardEvent, RefObject } from "react";
import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import type {
  ObjectSelectionCleanupActions,
  ObjectSelectionFocusActions,
} from "./objectSelectionControllerTypes.js";

export interface ObjectSelectionKeyboardContext {
  activeTab?: BrowseTabState;
  cleanupActions: ObjectSelectionCleanupActions;
  focusActions: ObjectSelectionFocusActions;
  focusedRowId?: string;
  rows: ObjectRow[];
  selectedIndexAnchor?: number;
  tableRef: RefObject<HTMLDivElement | null>;
  visibleRows: ObjectRow[];
  applySelectedRows(selectedRows: ObjectRow[]): Promise<boolean>;
  clearSelectedRows(): Promise<void>;
  openContextMenuForRow(row: ObjectRow, index: number, x: number, y: number): Promise<void>;
  openRow(row: ObjectRow): Promise<void>;
}

export interface ObjectSelectionKeyboardController {
  currentKeyboardRowIndex(tab: BrowseTabState): number | undefined;
  handleTableKeyDown(event: KeyboardEvent<HTMLDivElement>): Promise<void>;
  rowAtKeyboardFocus(tab: BrowseTabState): ObjectRow | undefined;
}
