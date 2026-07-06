import type {
  InputFocusActions,
  InputFocusActionsOptions,
} from "../../shortcuts/appKeyboardShortcutTypes.js";
import { createInputFocusActions } from "../../shortcuts/appKeyboardShortcutFocusActions.js";

export function useInputFocusActions({
  filterInputRef,
  pathInputRef,
}: InputFocusActionsOptions): InputFocusActions {
  return createInputFocusActions({ filterInputRef, pathInputRef });
}
