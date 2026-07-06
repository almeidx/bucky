import { useHotkeys } from "@tanstack/react-hotkeys";
import { useBucketContextMenuOpen, useContextMenuOpen } from "../../state/contextMenuStore.js";
import { controlOrMetaHotkeys } from "../../shortcuts/appKeyboardShortcutHelpers.js";
import type { UseAppKeyboardShortcutsOptions } from "../../shortcuts/appKeyboardShortcutTypes.js";
import { useAppWindowKeyboardShortcuts } from "./useAppWindowKeyboardShortcuts.js";

export type {
  CopySelectionKind,
  InputFocusActions,
  InputFocusActionsOptions,
  UseAppKeyboardShortcutsOptions,
} from "../../shortcuts/appKeyboardShortcutTypes.js";
export { isEditableTarget } from "../../shortcuts/appKeyboardShortcutHelpers.js";
export { useInputFocusActions } from "./useInputFocusActions.js";

export function useAppKeyboardShortcuts(options: UseAppKeyboardShortcutsOptions): void {
  const bucketContextMenuOpen = useBucketContextMenuOpen();
  const contextMenuOpen = useContextMenuOpen();

  useHotkeys(controlOrMetaHotkeys("K", options.openCommandPalette), {
    stopPropagation: false,
    target: typeof document === "undefined" ? null : document,
  });
  useAppWindowKeyboardShortcuts({
    ...options,
    bucketContextMenuOpen,
    contextMenuOpen,
  });
}
