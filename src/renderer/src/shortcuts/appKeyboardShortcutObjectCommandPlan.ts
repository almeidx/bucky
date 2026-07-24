import { hasActiveObjectSelection } from "./appKeyboardShortcutResolution.js";
import {
  isAppObjectActionShortcutAllowed,
  isAppObjectSelectionShortcutAllowed,
} from "./appKeyboardShortcutCommandGuards.js";
import type {
  AppKeyboardShortcutCommand,
  AppKeyboardShortcutCommandPlan,
  AppKeyboardShortcutCommandPlanOptions,
} from "./appKeyboardShortcutCommandTypes.js";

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
