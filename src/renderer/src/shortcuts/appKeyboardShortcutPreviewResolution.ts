import type { BrowseTabState, ObjectRow } from "../../../shared/types.js";
import { isPreviewableObjectRow } from "./appKeyboardShortcutHelpers.js";
import { hasActiveObjectSelection } from "./appKeyboardShortcutResolutionGuards.js";

export interface PreviewShortcutResolutionOptions {
  activeTab?: BrowseTabState;
  keyboardRowIndex?: number;
  selectedRows: readonly ObjectRow[];
  tableHasKeyboardFocus: boolean;
  visibleRows: readonly ObjectRow[];
}

export interface PreviewShortcutResolution {
  preventDefault: boolean;
  row?: ObjectRow;
}

export function resolvePreviewShortcut({
  activeTab,
  keyboardRowIndex,
  selectedRows,
  tableHasKeyboardFocus,
  visibleRows,
}: PreviewShortcutResolutionOptions): PreviewShortcutResolution {
  const selected = selectedRows.length === 1 ? selectedRows[0] : undefined;
  const selectedRow = isPreviewableObjectRow(selected) ? selected : undefined;
  const row =
    selectedRow ??
    previewRowAtKeyboardFocus({
      activeTab,
      keyboardRowIndex,
      tableHasKeyboardFocus,
      visibleRows,
    });

  const resolution: PreviewShortcutResolution = {
    preventDefault: Boolean(row || hasActiveObjectSelection(activeTab) || tableHasKeyboardFocus),
  };
  if (row) {
    resolution.row = row;
  }
  return resolution;
}

function previewRowAtKeyboardFocus({
  activeTab,
  keyboardRowIndex,
  tableHasKeyboardFocus,
  visibleRows,
}: Pick<
  PreviewShortcutResolutionOptions,
  "activeTab" | "keyboardRowIndex" | "tableHasKeyboardFocus" | "visibleRows"
>): ObjectRow | undefined {
  if (!tableHasKeyboardFocus || !activeTab) {
    return undefined;
  }
  const row = visibleRows[keyboardRowIndex ?? 0];
  return isPreviewableObjectRow(row) ? row : undefined;
}
