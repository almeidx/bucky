import { createStore, useSelector } from "@tanstack/react-store";
import type { BucketSummary, ObjectRow } from "../../../shared/types.js";
import type { ConnectionDialogSource, DialogSource } from "./dialogSources.js";

export interface ContextMenuState {
  x: number;
  y: number;
  source: DialogSource;
  rows: ObjectRow[];
  triggerId?: string;
}

export interface BucketContextMenuState {
  x: number;
  y: number;
  bucket: BucketSummary;
  source: ConnectionDialogSource;
  triggerId?: string;
}

export interface WorkspaceContextMenuState {
  x: number;
  y: number;
  source: DialogSource;
}

export interface ContextMenusState {
  contextMenu?: ContextMenuState;
  bucketContextMenu?: BucketContextMenuState;
  workspaceContextMenu?: WorkspaceContextMenuState;
}

export const INITIAL_CONTEXT_MENUS_STATE: ContextMenusState = {};

export const contextMenuStore = createStore(INITIAL_CONTEXT_MENUS_STATE, (store) => ({
  showContextMenu(menu: ContextMenuState): void {
    store.setState(() => ({
      contextMenu: menu,
      bucketContextMenu: undefined,
      workspaceContextMenu: undefined,
    }));
  },
  showBucketContextMenu(menu: BucketContextMenuState): void {
    store.setState(() => ({
      contextMenu: undefined,
      bucketContextMenu: menu,
      workspaceContextMenu: undefined,
    }));
  },
  showWorkspaceContextMenu(menu: WorkspaceContextMenuState): void {
    store.setState(() => ({
      contextMenu: undefined,
      bucketContextMenu: undefined,
      workspaceContextMenu: menu,
    }));
  },
  closeContextMenu(): void {
    store.setState((state) => ({ ...state, contextMenu: undefined }));
  },
  closeBucketContextMenu(): void {
    store.setState((state) => ({ ...state, bucketContextMenu: undefined }));
  },
  closeBucketContextMenuForTrigger(triggerId: string, source: ConnectionDialogSource): void {
    store.setState((state) => {
      const menu = state.bucketContextMenu;
      if (
        menu?.triggerId !== triggerId ||
        menu.source.tabId !== source.tabId ||
        menu.source.connectionId !== source.connectionId
      ) {
        return state;
      }
      return { ...state, bucketContextMenu: undefined };
    });
  },
  closeWorkspaceContextMenu(): void {
    store.setState((state) => ({ ...state, workspaceContextMenu: undefined }));
  },
  closeContextMenus(): void {
    store.setState(() => INITIAL_CONTEXT_MENUS_STATE);
  },
}));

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

export function useContextMenuState(): ContextMenusState {
  return useSelector(contextMenuStore);
}

export function useContextMenu(): ContextMenuState | undefined {
  return useSelector(contextMenuStore, (state) => state.contextMenu);
}

export function isContextMenuOpen(): boolean {
  return Boolean(contextMenuStore.state.contextMenu);
}

export function useContextMenuOpen(): boolean {
  return useSelector(contextMenuStore, (state) => Boolean(state.contextMenu));
}

export function useBucketContextMenu(): BucketContextMenuState | undefined {
  return useSelector(contextMenuStore, (state) => state.bucketContextMenu);
}

export function isBucketContextMenuOpen(): boolean {
  return Boolean(contextMenuStore.state.bucketContextMenu);
}

export function useBucketContextMenuOpen(): boolean {
  return useSelector(contextMenuStore, (state) => Boolean(state.bucketContextMenu));
}

export function useWorkspaceContextMenu(): WorkspaceContextMenuState | undefined {
  return useSelector(contextMenuStore, (state) => state.workspaceContextMenu);
}

export function useWorkspaceContextMenuOpen(): boolean {
  return useSelector(contextMenuStore, (state) => Boolean(state.workspaceContextMenu));
}
