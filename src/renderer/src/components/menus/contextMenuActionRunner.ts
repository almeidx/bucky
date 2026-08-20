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

export interface ContextMenuActions {
  runBucketContextMenuAction(action: (menu: BucketContextMenuState) => void): void;
  runContextMenuAction(action: (menu: ContextMenuState) => void): void;
}

export interface ContextMenuActionRunnerOptions {
  bucketContextMenu?: BucketContextMenuState;
  contextMenu?: ContextMenuState;
  closeBucketContextMenu(): void;
  closeContextMenu(): void;
  latestActiveTab(): BrowseTabState | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createContextMenuActions({
  bucketContextMenu,
  contextMenu,
  closeBucketContextMenu,
  closeContextMenu,
  latestActiveTab,
  setObjectPage,
}: ContextMenuActionRunnerOptions): ContextMenuActions {
  function runContextMenuAction(action: (menu: ContextMenuState) => void): void {
    const menu = contextMenu;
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

  function runBucketContextMenuAction(action: (menu: BucketContextMenuState) => void): void {
    const menu = bucketContextMenu;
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
