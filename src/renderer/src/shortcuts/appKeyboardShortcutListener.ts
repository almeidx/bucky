import { createAppKeyboardShortcutCommandRunner } from "./appKeyboardShortcutCommandRunner.js";
import { resolveAppKeyboardShortcutCommands } from "./appKeyboardShortcutCommandPlan.js";
import { createInputFocusActions } from "./appKeyboardShortcutFocusActions.js";
import {
  isObjectContextKeyboardFocus,
  isTableKeyboardFocus,
} from "./appKeyboardShortcutResolution.js";
import type { AppKeyboardShortcutListenerOptions } from "./appKeyboardShortcutTypes.js";

export function createAppKeyboardShortcutListener(
  options: AppKeyboardShortcutListenerOptions,
): (event: globalThis.KeyboardEvent) => void {
  const runCommand = createAppKeyboardShortcutCommandRunner({
    ...options,
    ...createInputFocusActions(options),
  });

  function isPreviewOverlayOpen(): boolean {
    return Boolean(
      options.previewOpen ||
      options.previewRequest ||
      document.querySelector("[data-preview-overlay]"),
    );
  }

  function tableHasKeyboardFocus(): boolean {
    return isTableKeyboardFocus(document.activeElement, options.tableRef.current);
  }

  return (event) => {
    const hasTableFocus = tableHasKeyboardFocus();
    const plan = resolveAppKeyboardShortcutCommands({
      activeTab: options.activeTab,
      bucketContextMenuOpen: options.bucketContextMenuOpen,
      contextMenuOpen: options.contextMenuOpen,
      dialogOpen: options.dialog.kind !== "none",
      event,
      keyboardRowIndex:
        options.activeTab && hasTableFocus
          ? options.currentKeyboardRowIndex(options.activeTab)
          : undefined,
      objectContextHasKeyboardFocus: isObjectContextKeyboardFocus(document.activeElement),
      paletteOpen: options.paletteOpen,
      previewOverlayOpen: isPreviewOverlayOpen(),
      selectedRows: options.selectedRows,
      tableHasKeyboardFocus: hasTableFocus,
      visibleRows: options.visibleRows,
    });

    if (plan.preventDefault) {
      event.preventDefault();
    }
    for (const command of plan.commands) {
      runCommand(command);
    }
  };
}
