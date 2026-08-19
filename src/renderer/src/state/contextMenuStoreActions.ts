import {
  contextMenuStore,
  type BucketContextMenuState,
  type ContextMenuState,
  type WorkspaceContextMenuState,
} from "./contextMenuStoreCore.js";

export function showContextMenu(menu: ContextMenuState): void {
  contextMenuStore.actions.showContextMenu(menu);
}

export function showBucketContextMenu(menu: BucketContextMenuState): void {
  contextMenuStore.actions.showBucketContextMenu(menu);
}

export function showWorkspaceContextMenu(menu: WorkspaceContextMenuState): void {
  contextMenuStore.actions.showWorkspaceContextMenu(menu);
}

export function closeContextMenu(): void {
  contextMenuStore.actions.closeContextMenu();
}

export function closeBucketContextMenu(): void {
  contextMenuStore.actions.closeBucketContextMenu();
}

export function closeBucketContextMenuForTrigger(
  triggerId: string,
  source: BucketContextMenuState["source"],
): void {
  contextMenuStore.actions.closeBucketContextMenuForTrigger(triggerId, source);
}

export function closeWorkspaceContextMenu(): void {
  contextMenuStore.actions.closeWorkspaceContextMenu();
}

export function closeContextMenus(): void {
  contextMenuStore.actions.closeContextMenus();
}
