import {
  isPlainF5RefreshShortcut,
  resolveAcceleratorShortcutCommands,
} from "./appKeyboardShortcutAcceleratorCommandPlan.js";
import {
  isAppObjectActionShortcutAllowed,
  isAppObjectSelectionShortcutAllowed,
} from "./appKeyboardShortcutCommandGuards.js";
import { createAppKeyboardShortcutCommandRunner } from "./appKeyboardShortcutCommandRunner.js";
import {
  type AppKeyboardShortcutCommand,
  type AppKeyboardShortcutCommandPlan,
  type AppKeyboardShortcutCommandPlanOptions,
} from "./appKeyboardShortcutCommandTypes.js";
import { createInputFocusActions } from "./appKeyboardShortcutFocusActions.js";
import { isPreviewShortcutKey } from "./appKeyboardShortcutHelpers.js";
import {
  hasActiveObjectSelection,
  isObjectContextKeyboardFocus,
  isTableKeyboardFocus,
  resolvePreviewShortcut,
} from "./appKeyboardShortcutResolution.js";
import {
  hasOpenAppTransientSurfaceElement,
  isAppTransientSurfaceOpen,
} from "./appKeyboardShortcutSurfaceGuards.js";
import { type AppKeyboardShortcutListenerOptions } from "./appKeyboardShortcutTypes.js";
export type {
  AppKeyboardShortcutCommand,
  AppKeyboardShortcutCommandPlan,
  AppKeyboardShortcutCommandPlanEvent,
  AppKeyboardShortcutCommandPlanOptions,
} from "./appKeyboardShortcutCommandTypes.js";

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
      diagnosticsOpen: options.diagnosticsOpen,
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
      transientSurfaceElementOpen: hasOpenAppTransientSurfaceElement(document),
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

export function resolveAppKeyboardShortcutCommands(
  options: AppKeyboardShortcutCommandPlanOptions,
): AppKeyboardShortcutCommandPlan {
  if (options.transientSurfaceElementOpen || isAppTransientSurfaceOpen(options)) {
    return { commands: [], preventDefault: isPlainF5RefreshShortcut(options.event) };
  }

  const plans = [
    resolveObjectSelectionShortcutCommands(options),
    resolvePreviewShortcutCommands(options),
    resolveAcceleratorShortcutCommands(options),
  ];
  const commands = plans.flatMap((plan) => plan.commands);

  return {
    commands,
    preventDefault: plans.some((plan) => plan.preventDefault),
  };
}

export function resolveObjectSelectionShortcutCommands(
  options: AppKeyboardShortcutCommandPlanOptions,
): AppKeyboardShortcutCommandPlan {
  const { activeTab, event, selectedRows } = options;
  const commands: AppKeyboardShortcutCommand[] = [];

  if (!isAppObjectSelectionShortcutAllowed(options)) {
    return { commands, preventDefault: false };
  }

  if (event.key === "Escape" && hasActiveObjectSelection(activeTab)) {
    commands.push({ command: "clear-selected-rows" });
  }
  if (
    event.key === "Delete" &&
    selectedRows.length > 0 &&
    isAppObjectActionShortcutAllowed(options)
  ) {
    commands.push({ command: "request-delete" });
  }
  if (event.key === "F2" && selectedRows.length > 0 && isAppObjectActionShortcutAllowed(options)) {
    commands.push({ command: "open-single-object-rename" });
  }

  return { commands, preventDefault: commands.length > 0 };
}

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
