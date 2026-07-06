import { useEffect } from "react";
import type { BrowseTabState } from "../../../../shared/types.js";
import { useEscapeHotkey } from "../../hooks/shortcuts/useEscapeHotkey.js";
import { useBucketContextMenu, useContextMenu } from "../../state/contextMenuStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { createContextMenuActions, type ContextMenuActions } from "./contextMenuActionRunner.js";

interface ContextMenuActionsOptions {
  closeBucketContextMenu(): void;
  closeContextMenu(): void;
  closeContextMenus(): void;
  latestActiveTab(): BrowseTabState | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
}

export type { ContextMenuActions };

export function useContextMenuActions({
  closeBucketContextMenu,
  closeContextMenu,
  closeContextMenus,
  latestActiveTab,
  setObjectPage,
}: ContextMenuActionsOptions): ContextMenuActions {
  const bucketContextMenu = useBucketContextMenu();
  const contextMenu = useContextMenu();
  const contextMenuOpen = Boolean(contextMenu || bucketContextMenu);

  useEffect(() => {
    if (!contextMenuOpen) {
      return undefined;
    }
    const close = () => {
      closeContextMenus();
    };
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [closeContextMenus, contextMenuOpen]);

  useEscapeHotkey({
    enabled: contextMenuOpen,
    onEscape: closeContextMenus,
    preventDefault: false,
  });

  return createContextMenuActions({
    bucketContextMenu,
    closeBucketContextMenu,
    closeContextMenu,
    contextMenu,
    latestActiveTab,
    setObjectPage,
  });
}
