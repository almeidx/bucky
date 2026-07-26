import type { BrowseTabState } from "../../../shared/types.js";
import { isEditableTarget } from "./appKeyboardShortcutHelpers.js";
import {
  isAppTransientSurfaceOpen,
  type AppTransientSurfaceState,
} from "./appKeyboardShortcutSurfaceGuards.js";

export interface ObjectSelectionShortcutContext extends AppTransientSurfaceState {
  target: EventTarget | null;
}

export function shouldHandleObjectSelectionShortcut(
  context: ObjectSelectionShortcutContext,
): boolean {
  return !isEditableTarget(context.target) && !isAppTransientSurfaceOpen(context);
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
