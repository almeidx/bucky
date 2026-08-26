import type { HeadObjectDetails, PreviewResult } from "../../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../../state/objectDetailsStore.js";
import type {
  ObjectDetailsRequestState,
  RequestUpdater,
} from "../../../state/requestLifecycleStore.js";
import {
  createBrowserCleanupActions,
  type BrowserCleanupActions as BrowserCleanupActionsContract,
} from "./browserCleanupActions.js";

interface BrowserCleanupActionsOptions {
  beginObjectDetailsRequest(): number;
  bucketContextMenuOpen(): boolean;
  closeContextMenus(): void;
  contextMenuOpen(): boolean;
  dialogOpen(): boolean;
  invalidateDirectJumpRequest(): void;
  invalidateLoadAllRequest(): void;
  invalidateObjectDetailsRequest(): void;
  invalidatePageListRequest(): void;
  isCurrentObjectDetailsRequest(requestId: number): boolean;
  paletteOpen(): boolean;
  previewOpen(): boolean;
  previewRequestOpen(): boolean;
  setFocusedRowId(rowId: string | undefined): void;
  setNavigationRowId(rowId: string | undefined): void;
  setInspector(update: ObjectDetailsUpdater<HeadObjectDetails>): void;
  setObjectDetailsRequest(update: RequestUpdater<ObjectDetailsRequestState>): void;
  setPreview(update: ObjectDetailsUpdater<PreviewResult>): void;
  setSelectedIndexAnchor(index: number | undefined): void;
}

export type { BrowserCleanupActions } from "./browserCleanupActions.js";

export function useBrowserCleanupActions({
  beginObjectDetailsRequest,
  bucketContextMenuOpen,
  closeContextMenus,
  contextMenuOpen,
  dialogOpen,
  invalidateDirectJumpRequest,
  invalidateLoadAllRequest,
  invalidateObjectDetailsRequest,
  invalidatePageListRequest,
  isCurrentObjectDetailsRequest,
  paletteOpen,
  previewOpen,
  previewRequestOpen,
  setFocusedRowId,
  setNavigationRowId,
  setInspector,
  setObjectDetailsRequest,
  setPreview,
  setSelectedIndexAnchor,
}: BrowserCleanupActionsOptions): BrowserCleanupActionsContract {
  return createBrowserCleanupActions({
    beginObjectDetailsRequest,
    bucketContextMenuOpen,
    closeContextMenus,
    contextMenuOpen,
    dialogOpen,
    invalidateDirectJumpRequest,
    invalidateLoadAllRequest,
    invalidateObjectDetailsRequest,
    invalidatePageListRequest,
    isCurrentObjectDetailsRequest,
    paletteOpen,
    previewOpen,
    previewPopoverOpen: () => Boolean(document.querySelector("[data-preview-overlay]")),
    previewRequestOpen,
    setFocusedRowId,
    setNavigationRowId,
    setInspector,
    setObjectDetailsRequest,
    setPreview,
    setSelectedIndexAnchor,
  });
}
