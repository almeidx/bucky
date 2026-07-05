import { useSelector } from "@tanstack/react-store";
import {
  contextMenuStore,
  type BucketContextMenuState,
  type ContextMenusState,
  type ContextMenuState,
} from "./contextMenuStoreCore.js";

export function useContextMenuState(): ContextMenusState {
  return useSelector(contextMenuStore);
}

export function useContextMenu(): ContextMenuState | undefined {
  return useSelector(contextMenuStore, (state) => state.contextMenu);
}

export function useContextMenuOpen(): boolean {
  return useSelector(contextMenuStore, (state) => Boolean(state.contextMenu));
}

export function useBucketContextMenu(): BucketContextMenuState | undefined {
  return useSelector(contextMenuStore, (state) => state.bucketContextMenu);
}

export function useBucketContextMenuOpen(): boolean {
  return useSelector(contextMenuStore, (state) => Boolean(state.bucketContextMenu));
}
