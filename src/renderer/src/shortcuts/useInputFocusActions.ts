import type { InputFocusActions, InputFocusActionsOptions } from "./appKeyboardShortcutTypes.js";
import { createInputFocusActions } from "./appKeyboardShortcutFocusActions.js";

export function useInputFocusActions({
  filterInputRef,
  pathInputRef,
}: InputFocusActionsOptions): InputFocusActions {
  return createInputFocusActions({ filterInputRef, pathInputRef });
}
