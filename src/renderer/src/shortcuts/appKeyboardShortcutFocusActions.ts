import type { InputFocusActions, InputFocusActionsOptions } from "./appKeyboardShortcutTypes.js";

export function createInputFocusActions({
  filterInputRef,
  pathInputRef,
}: InputFocusActionsOptions): InputFocusActions {
  function focusPathInput(): void {
    pathInputRef.current?.focus();
    pathInputRef.current?.select();
  }

  function focusFilterInput(): void {
    filterInputRef.current?.focus();
    filterInputRef.current?.select();
  }

  return { focusFilterInput, focusPathInput };
}
