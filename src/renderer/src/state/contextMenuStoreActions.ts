import {
  contextMenuStore,
  type BucketContextMenuState,
  type ContextMenuState,
} from "./contextMenuStoreCore.js";

export function showContextMenu(menu: ContextMenuState): void {
  contextMenuStore.actions.showContextMenu(menu);
}

export function showBucketContextMenu(menu: BucketContextMenuState): void {
  contextMenuStore.actions.showBucketContextMenu(menu);
}

export function closeContextMenu(): void {
  contextMenuStore.actions.closeContextMenu();
}

export function closeBucketContextMenu(): void {
  contextMenuStore.actions.closeBucketContextMenu();
}

export function closeContextMenus(): void {
  contextMenuStore.actions.closeContextMenus();
}
