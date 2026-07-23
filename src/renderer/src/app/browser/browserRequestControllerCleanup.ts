import {
  useBrowserCleanupActions,
  type BrowserCleanupActions,
} from "../../components/browser/cleanup/useBrowserCleanupActions.js";
import { useCommandPaletteOpen } from "../../state/commandPaletteStore.js";
import { useBucketContextMenuOpen, useContextMenuOpen } from "../../state/contextMenuStore.js";
import { useObjectPreviewOpen } from "../../state/objectDetailsStore.js";
import type { RequestGuards } from "../request-guards/requestGuardRunner.js";
import type { BrowserRequestControllerStoreAccess } from "./browserRequestControllerState.js";
import type { BrowserRequestControllerOptions } from "./browserRequestControllerTypes.js";

interface BrowserRequestControllerCleanupOptions {
  controllerOptions: BrowserRequestControllerOptions;
  controllerState: BrowserRequestControllerStoreAccess;
  guards: RequestGuards;
}

export function useBrowserRequestControllerCleanup({
  controllerOptions,
  controllerState,
  guards,
}: BrowserRequestControllerCleanupOptions): BrowserCleanupActions {
  const bucketContextMenuOpen = useBucketContextMenuOpen();
  const contextMenuOpen = useContextMenuOpen();
  const paletteOpen = useCommandPaletteOpen();
  const previewOpen = useObjectPreviewOpen();

  return useBrowserCleanupActions({
    beginObjectDetailsRequest: guards.beginObjectDetailsRequest,
    bucketContextMenuOpen,
    closeContextMenus: controllerOptions.closeContextMenus,
    contextMenuOpen,
    dialogOpen: controllerOptions.dialogOpen,
    invalidateDirectJumpRequest: guards.invalidateDirectJumpRequest,
    invalidateLoadAllRequest: guards.invalidateLoadAllRequest,
    invalidateObjectDetailsRequest: guards.invalidateObjectDetailsRequest,
    invalidatePageListRequest: guards.invalidatePageListRequest,
    isCurrentObjectDetailsRequest: guards.isCurrentObjectDetailsRequest,
    paletteOpen,
    previewOpen,
    previewRequestOpen: Boolean(controllerState.state.previewRequest),
    setFocusedRowId: controllerState.setFocusedRowId,
    setInspector: controllerOptions.setInspector,
    setObjectDetailsRequest: controllerState.setObjectDetailsRequest,
    setPreview: controllerOptions.setPreview,
    setSelectedIndexAnchor: controllerState.setSelectedIndexAnchor,
  });
}
