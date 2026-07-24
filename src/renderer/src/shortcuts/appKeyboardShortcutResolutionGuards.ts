import type { BrowseTabState } from "../../../shared/types.js";
import { isEditableTarget } from "./appKeyboardShortcutHelpers.js";

export interface ObjectSelectionShortcutContext {
  bucketContextMenuOpen: boolean;
  contextMenuOpen: boolean;
  dialogOpen: boolean;
  paletteOpen: boolean;
  previewOverlayOpen: boolean;
  target: EventTarget | null;
}

export function shouldHandleObjectSelectionShortcut({
  bucketContextMenuOpen,
  contextMenuOpen,
  dialogOpen,
  paletteOpen,
  previewOverlayOpen,
  target,
}: ObjectSelectionShortcutContext): boolean {
  return (
    !isEditableTarget(target) &&
    !dialogOpen &&
    !paletteOpen &&
    !contextMenuOpen &&
    !bucketContextMenuOpen &&
    !previewOverlayOpen
  );
}

export function hasActiveObjectSelection(activeTab?: BrowseTabState): boolean {
  return Boolean(
    activeTab && (activeTab.selectedKeys.length > 0 || (activeTab.selectedRowIds?.length ?? 0) > 0),
  );
}

export function isTableKeyboardFocus(
  activeElement: Element | null,
  tableElement: HTMLElement | null,
): boolean {
  return Boolean(activeElement && tableElement?.contains(activeElement));
}

export function isObjectContextKeyboardFocus(activeElement: Element | null): boolean {
  return Boolean(activeElement?.closest("[data-object-shortcut-scope]"));
}
