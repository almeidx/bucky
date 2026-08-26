import {
  useBrowserCleanupActions,
  type BrowserCleanupActions,
} from "../../components/browser/cleanup/useBrowserCleanupActions.js";
import { isCommandPaletteOpen } from "../../state/commandPaletteStore.js";
import { isBucketContextMenuOpen, isContextMenuOpen } from "../../state/contextMenuStore.js";
import { isObjectPreviewOpen } from "../../state/objectDetailsStore.js";
import {
  setFocusedRowId,
  setNavigationRowId,
  setSelectedIndexAnchor,
} from "../../state/objectListFocusStore.js";
import {
  isPreviewRequestOpen,
  setObjectDetailsRequest,
} from "../../state/requestLifecycleStore.js";
import type { RequestGuards } from "../request-guards/requestGuardRunner.js";
import type { BrowserRequestControllerOptions } from "./browserRequestControllerTypes.js";

interface BrowserRequestControllerCleanupOptions {
  controllerOptions: BrowserRequestControllerOptions;
  guards: RequestGuards;
}

// Every open-surface flag here is read when a cleanup guard runs, never during
// render, so these are call-time store reads rather than subscriptions: the app
// root has no reason to re-render because a context menu opened.
export function useBrowserRequestControllerCleanup({
  controllerOptions,
  guards,
}: BrowserRequestControllerCleanupOptions): BrowserCleanupActions {
  return useBrowserCleanupActions({
    beginObjectDetailsRequest: guards.beginObjectDetailsRequest,
    bucketContextMenuOpen: isBucketContextMenuOpen,
    closeContextMenus: controllerOptions.closeContextMenus,
    contextMenuOpen: isContextMenuOpen,
    dialogOpen: controllerOptions.dialogOpen,
    invalidateDirectJumpRequest: guards.invalidateDirectJumpRequest,
    invalidateLoadAllRequest: guards.invalidateLoadAllRequest,
    invalidateObjectDetailsRequest: guards.invalidateObjectDetailsRequest,
    invalidatePageListRequest: guards.invalidatePageListRequest,
    isCurrentObjectDetailsRequest: guards.isCurrentObjectDetailsRequest,
    paletteOpen: isCommandPaletteOpen,
    previewOpen: isObjectPreviewOpen,
    previewRequestOpen: isPreviewRequestOpen,
    setFocusedRowId,
    setNavigationRowId,
    setInspector: controllerOptions.setInspector,
    setObjectDetailsRequest,
    setPreview: controllerOptions.setPreview,
    setSelectedIndexAnchor,
  });
}
