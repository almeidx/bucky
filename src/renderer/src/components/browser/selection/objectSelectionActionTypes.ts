import type { BrowseTabState, ObjectRow } from "../../../../../shared/types.js";
import type {
  ObjectSelectionCleanupActions,
  ObjectSelectionFocusActions,
} from "./objectSelectionControllerTypes.js";

export interface PointerSelectionModifiers {
  shiftKey: boolean;
  toggleKey: boolean;
}

export interface ObjectSelectionActionRunnerOptions {
  cleanupActions: ObjectSelectionCleanupActions;
  closeContextMenus(): void;
  focusedRowId?: string;
  focusActions: ObjectSelectionFocusActions;
  latestActiveTab(): BrowseTabState | undefined;
  loadInspector(key: string): Promise<void>;
  rows: ObjectRow[];
  selectedIndexAnchor?: number;
  updateViewState(patch: Partial<BrowseTabState>, failureLabel: string): Promise<boolean>;
  visibleRows: ObjectRow[];
}

export interface ObjectSelectionActions {
  applySelectedRows(rows: ObjectRow[]): Promise<boolean>;
  applySelectedRowsByIds(rowIds: string[]): Promise<boolean>;
  clearSelectedRows(): Promise<void>;
  selectAllLoaded(): Promise<void>;
  selectRow(row: ObjectRow, index: number, modifiers: PointerSelectionModifiers): Promise<void>;
}
