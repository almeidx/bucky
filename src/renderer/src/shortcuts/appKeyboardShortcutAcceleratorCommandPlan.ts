import { isEditableTarget } from "./appKeyboardShortcutHelpers.js";
import {
  isAppObjectActionShortcutAllowed,
  isAppObjectSelectionShortcutAllowed,
} from "./appKeyboardShortcutCommandGuards.js";
import type {
  AppKeyboardShortcutCommand,
  AppKeyboardShortcutCommandPlan,
  AppKeyboardShortcutCommandPlanEvent,
  AppKeyboardShortcutCommandPlanOptions,
} from "./appKeyboardShortcutCommandTypes.js";

export function resolveAcceleratorShortcutCommands(
  options: AppKeyboardShortcutCommandPlanOptions,
): AppKeyboardShortcutCommandPlan {
  const { activeTab, event } = options;
  const commands: AppKeyboardShortcutCommand[] = [];
  let preventDefault = false;

  function pushPreventedCommand(command: AppKeyboardShortcutCommand): void {
    preventDefault = true;
    commands.push(command);
  }

  if (!isControlOrMetaShortcut(event)) {
    return { commands, preventDefault };
  }

  const key = event.key.toLowerCase();
  if (key === "l") {
    pushPreventedCommand({ command: "focus-path-input" });
  }
  if (key === "f" && isAppObjectSelectionShortcutAllowed(options)) {
    pushPreventedCommand({ command: "focus-filter-input" });
  }
  if (key === "r") {
    preventDefault = true;
    if (activeTab) {
      commands.push({ command: "refresh-prefix", tab: activeTab });
    }
  }
  if (key === "w" && !isEditableTarget(event.target)) {
    pushPreventedCommand({ command: "close-active-tab" });
  }
  if (key === "i" && !isEditableTarget(event.target)) {
    pushPreventedCommand({ command: "toggle-inspector" });
  }
  if (key === "d" && isAppObjectActionShortcutAllowed(options)) {
    pushPreventedCommand({ command: "request-download" });
  }
  if (key === "u" && isAppObjectActionShortcutAllowed(options)) {
    pushPreventedCommand({ command: "request-upload" });
  }
  if (key === "c" && isAppObjectActionShortcutAllowed(options)) {
    pushPreventedCommand({ command: "copy-selection", kind: event.shiftKey ? "uri" : "key" });
  }
  if (key === "a" && isAppObjectActionShortcutAllowed(options)) {
    pushPreventedCommand({ command: "select-all-loaded" });
  }

  return { commands, preventDefault };
}

function isControlOrMetaShortcut(event: AppKeyboardShortcutCommandPlanEvent): boolean {
  return event.ctrlKey || event.metaKey;
}
