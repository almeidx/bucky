import type { BrowseTabState } from "../../../../shared/types.js";
import {
  isActiveConnectionDialogSource,
  isActiveDialogSource,
} from "../../state/dialogSourceActiveGuards.js";
import type { BucketContextMenuState, ContextMenuState } from "../../state/contextMenuStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";

export const STALE_CONTEXT_MENU_STATUS =
  "Context menu selection changed. Open the menu again to act on items.";
export const STALE_BUCKET_CONTEXT_MENU_STATUS =
  "Bucket context changed. Open the bucket menu again to continue.";

// The menu is passed in rather than read from the store: a menu item dismisses
// its menu before running its action, so by the time these run the store has
// already been cleared. The component that rendered the menu supplies the one it
// was showing.
export interface ContextMenuActions {
  runBucketContextMenuAction(
    menu: BucketContextMenuState | undefined,
    action: (menu: BucketContextMenuState) => void,
  ): void;
  runContextMenuAction(
    menu: ContextMenuState | undefined,
    action: (menu: ContextMenuState) => void,
  ): void;
}

export interface ContextMenuActionRunnerOptions {
  closeBucketContextMenu(): void;
  closeContextMenu(): void;
  latestActiveTab(): BrowseTabState | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createContextMenuActions({
  closeBucketContextMenu,
  closeContextMenu,
  latestActiveTab,
  setObjectPage,
}: ContextMenuActionRunnerOptions): ContextMenuActions {
  function runContextMenuAction(
    menu: ContextMenuState | undefined,
    action: (menu: ContextMenuState) => void,
  ): void {
    if (!menu) {
      return;
    }
    closeContextMenu();
    if (!isActiveDialogSource(latestActiveTab(), menu.source)) {
      setObjectPage((current) => ({
        ...current,
        status: STALE_CONTEXT_MENU_STATUS,
      }));
      return;
    }
    action(menu);
  }

  function runBucketContextMenuAction(
    menu: BucketContextMenuState | undefined,
    action: (menu: BucketContextMenuState) => void,
  ): void {
    if (!menu) {
      return;
    }
    closeBucketContextMenu();
    if (!isActiveConnectionDialogSource(latestActiveTab(), menu.source)) {
      setObjectPage((current) => ({
        ...current,
        status: STALE_BUCKET_CONTEXT_MENU_STATUS,
      }));
      return;
    }
    action(menu);
  }

  return { runBucketContextMenuAction, runContextMenuAction };
}
