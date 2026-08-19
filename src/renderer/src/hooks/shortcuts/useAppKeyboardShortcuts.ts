import { useHotkeys } from "@tanstack/react-hotkeys";
import { useEffect } from "react";
import { createInputFocusActions } from "../../shortcuts/appKeyboardShortcutFocusActions.js";
import { controlOrMetaHotkeys } from "../../shortcuts/appKeyboardShortcutHelpers.js";
import { createAppKeyboardShortcutListener } from "../../shortcuts/appKeyboardShortcutListener.js";
import {
  hasOpenAppTransientSurfaceElement,
  isAppTransientSurfaceOpen,
} from "../../shortcuts/appKeyboardShortcutSurfaceGuards.js";
import {
  type AppKeyboardShortcutListenerOptions,
  type InputFocusActions,
  type InputFocusActionsOptions,
  type UseAppKeyboardShortcutsOptions,
} from "../../shortcuts/appKeyboardShortcutTypes.js";
import { useBucketContextMenuOpen, useContextMenuOpen } from "../../state/contextMenuStore.js";
export type {
  CopySelectionKind,
  InputFocusActions,
  InputFocusActionsOptions,
  UseAppKeyboardShortcutsOptions,
} from "../../shortcuts/appKeyboardShortcutTypes.js";
export { isEditableTarget } from "../../shortcuts/appKeyboardShortcutHelpers.js";

export function useAppKeyboardShortcuts(options: UseAppKeyboardShortcutsOptions): void {
  const bucketContextMenuOpen = useBucketContextMenuOpen();
  const contextMenuOpen = useContextMenuOpen();
  const transientSurfaceOpen = isAppTransientSurfaceOpen({
    bucketContextMenuOpen,
    contextMenuOpen,
    diagnosticsOpen: options.diagnosticsOpen,
    dialogOpen: options.dialog.kind !== "none",
    paletteOpen: options.paletteOpen,
    previewOverlayOpen: Boolean(options.previewOpen || options.previewRequest),
  });

  useHotkeys(
    controlOrMetaHotkeys("K", () => {
      if (
        !transientSurfaceOpen &&
        !hasOpenAppTransientSurfaceElement(typeof document === "undefined" ? null : document)
      ) {
        options.openCommandPalette();
      }
    }),
    {
      enabled: !transientSurfaceOpen,
      stopPropagation: false,
      target: typeof document === "undefined" ? null : document,
    },
  );
  useAppWindowKeyboardShortcuts({
    ...options,
    bucketContextMenuOpen,
    contextMenuOpen,
  });
}

export function useAppWindowKeyboardShortcuts(options: AppKeyboardShortcutListenerOptions): void {
  useEffect(() => {
    const listener = createAppKeyboardShortcutListener(options);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  });
}

export function useInputFocusActions({
  filterInputRef,
  pathInputRef,
}: InputFocusActionsOptions): InputFocusActions {
  return createInputFocusActions({ filterInputRef, pathInputRef });
}
