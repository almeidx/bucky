import type { BrowseTabState } from "../../../../shared/types.js";
import { useBucketContextMenu, useContextMenu } from "../../state/contextMenuStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { createContextMenuActions, type ContextMenuActions } from "./contextMenuActionRunner.js";

interface ContextMenuActionsOptions {
  closeBucketContextMenu(): void;
  closeContextMenu(): void;
  latestActiveTab(): BrowseTabState | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
}

export type { ContextMenuActions };

export function useContextMenuActions({
  closeBucketContextMenu,
  closeContextMenu,
  latestActiveTab,
  setObjectPage,
}: ContextMenuActionsOptions): ContextMenuActions {
  const bucketContextMenu = useBucketContextMenu();
  const contextMenu = useContextMenu();

  return createContextMenuActions({
    bucketContextMenu,
    closeBucketContextMenu,
    closeContextMenu,
    contextMenu,
    latestActiveTab,
    setObjectPage,
  });
}
