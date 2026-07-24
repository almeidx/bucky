import { createStore } from "@tanstack/react-store";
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

export interface ContextMenusState {
  contextMenu?: ContextMenuState;
  bucketContextMenu?: BucketContextMenuState;
}

export const INITIAL_CONTEXT_MENUS_STATE: ContextMenusState = {};

export const contextMenuStore = createStore(INITIAL_CONTEXT_MENUS_STATE, (store) => ({
  showContextMenu(menu: ContextMenuState): void {
    store.setState(() => ({
      contextMenu: menu,
      bucketContextMenu: undefined,
    }));
  },
  showBucketContextMenu(menu: BucketContextMenuState): void {
    store.setState(() => ({
      contextMenu: undefined,
      bucketContextMenu: menu,
    }));
  },
  closeContextMenu(): void {
    store.setState((state) => ({ ...state, contextMenu: undefined }));
  },
  closeBucketContextMenu(): void {
    store.setState((state) => ({ ...state, bucketContextMenu: undefined }));
  },
  closeContextMenus(): void {
    store.setState(() => INITIAL_CONTEXT_MENUS_STATE);
  },
}));
