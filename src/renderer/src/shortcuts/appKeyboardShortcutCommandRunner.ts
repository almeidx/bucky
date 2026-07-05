import type {
  InputFocusActions,
  UseAppKeyboardShortcutsOptions,
} from "./appKeyboardShortcutTypes.js";
import type { AppKeyboardShortcutCommand } from "./appKeyboardShortcutCommandTypes.js";

type AppKeyboardShortcutCommandActions = Pick<
  UseAppKeyboardShortcutsOptions,
  | "clearSelectedRows"
  | "requestDelete"
  | "openSingleObjectRename"
  | "previewObject"
  | "refreshPrefix"
  | "closeActiveTab"
  | "toggleInspector"
  | "requestDownload"
  | "requestUpload"
  | "copySelection"
  | "selectAllLoaded"
> &
  InputFocusActions;

export function createAppKeyboardShortcutCommandRunner(
  actions: AppKeyboardShortcutCommandActions,
): (command: AppKeyboardShortcutCommand) => void {
  return (command) => runAppKeyboardShortcutCommand(command, actions);
}

export function runAppKeyboardShortcutCommand(
  command: AppKeyboardShortcutCommand,
  actions: AppKeyboardShortcutCommandActions,
): void {
  switch (command.command) {
    case "clear-selected-rows":
      void actions.clearSelectedRows();
      break;
    case "request-delete":
      void actions.requestDelete();
      break;
    case "open-single-object-rename":
      actions.openSingleObjectRename();
      break;
    case "preview-object":
      void actions.previewObject(command.key);
      break;
    case "focus-path-input":
      actions.focusPathInput();
      break;
    case "focus-filter-input":
      actions.focusFilterInput();
      break;
    case "refresh-prefix":
      void actions.refreshPrefix(command.tab);
      break;
    case "close-active-tab":
      void actions.closeActiveTab();
      break;
    case "toggle-inspector":
      void actions.toggleInspector();
      break;
    case "request-download":
      void actions.requestDownload();
      break;
    case "request-upload":
      void actions.requestUpload();
      break;
    case "copy-selection":
      void actions.copySelection(command.kind);
      break;
    case "select-all-loaded":
      void actions.selectAllLoaded();
      break;
  }
}
