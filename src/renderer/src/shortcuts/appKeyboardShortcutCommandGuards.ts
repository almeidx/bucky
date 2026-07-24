import { shouldHandleObjectSelectionShortcut } from "./appKeyboardShortcutResolution.js";
import type { AppKeyboardShortcutCommandPlanOptions } from "./appKeyboardShortcutCommandTypes.js";

type ObjectSelectionShortcutGateOptions = Pick<
  AppKeyboardShortcutCommandPlanOptions,
  | "bucketContextMenuOpen"
  | "contextMenuOpen"
  | "dialogOpen"
  | "event"
  | "paletteOpen"
  | "previewOverlayOpen"
>;

export function isAppObjectSelectionShortcutAllowed({
  bucketContextMenuOpen,
  contextMenuOpen,
  dialogOpen,
  event,
  paletteOpen,
  previewOverlayOpen,
}: ObjectSelectionShortcutGateOptions): boolean {
  return shouldHandleObjectSelectionShortcut({
    bucketContextMenuOpen,
    contextMenuOpen,
    dialogOpen,
    paletteOpen,
    previewOverlayOpen,
    target: event.target,
  });
}

export function isAppObjectActionShortcutAllowed(
  options: ObjectSelectionShortcutGateOptions &
    Pick<AppKeyboardShortcutCommandPlanOptions, "objectContextHasKeyboardFocus">,
): boolean {
  return options.objectContextHasKeyboardFocus && isAppObjectSelectionShortcutAllowed(options);
}
