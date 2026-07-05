import { isPreviewShortcutKey } from "./appKeyboardShortcutHelpers.js";
import { resolvePreviewShortcut } from "./appKeyboardShortcutResolution.js";
import { isAppObjectSelectionShortcutAllowed } from "./appKeyboardShortcutCommandGuards.js";
import type {
  AppKeyboardShortcutCommandPlan,
  AppKeyboardShortcutCommandPlanOptions,
} from "./appKeyboardShortcutCommandTypes.js";

export function resolvePreviewShortcutCommands(
  options: AppKeyboardShortcutCommandPlanOptions,
): AppKeyboardShortcutCommandPlan {
  const { activeTab, event, keyboardRowIndex, selectedRows, tableHasKeyboardFocus, visibleRows } =
    options;

  if (!isPreviewShortcutKey(event.key) || !isAppObjectSelectionShortcutAllowed(options)) {
    return { commands: [], preventDefault: false };
  }

  const previewShortcut = resolvePreviewShortcut({
    activeTab,
    keyboardRowIndex,
    selectedRows,
    tableHasKeyboardFocus,
    visibleRows,
  });
  return {
    commands: previewShortcut.row
      ? [{ command: "preview-object", key: previewShortcut.row.key }]
      : [],
    preventDefault: previewShortcut.preventDefault,
  };
}
