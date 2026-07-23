import type { HeadObjectDetails, PreviewResult } from "../../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../../state/objectDetailsStore.js";
import type {
  ObjectDetailsRequestState,
  RequestUpdater,
} from "../../../state/requestLifecycleStore.js";
import { createBrowserObjectDetailsCleanupActions } from "./browserObjectDetailsCleanupActions.js";
import { createBrowserOverlayCleanupGuards } from "./browserOverlayCleanupGuards.js";
import { createBrowserPreviewCleanupActions } from "../preview/browserPreviewCleanupActions.js";
import { createBrowserSelectionCleanupActions } from "./browserSelectionCleanupActions.js";

export interface BrowserCleanupActionsOptions {
  beginObjectDetailsRequest(): number;
  bucketContextMenuOpen: boolean;
  closeContextMenus(): void;
  contextMenuOpen: boolean;
  dialogOpen: boolean;
  invalidateDirectJumpRequest(): void;
  invalidateLoadAllRequest(): void;
  invalidateObjectDetailsRequest(): void;
  invalidatePageListRequest(): void;
  isCurrentObjectDetailsRequest(requestId: number): boolean;
  paletteOpen: boolean;
  previewOpen: boolean;
  previewPopoverOpen(): boolean;
  previewRequestOpen: boolean;
  setFocusedRowId(rowId: string | undefined): void;
  setInspector(update: ObjectDetailsUpdater<HeadObjectDetails>): void;
  setObjectDetailsRequest(update: RequestUpdater<ObjectDetailsRequestState>): void;
  setPreview(update: ObjectDetailsUpdater<PreviewResult>): void;
  setSelectedIndexAnchor(index: number | undefined): void;
}

export interface BrowserCleanupActions {
  beginObjectDetailsLoad(): number;
  clearBrowserSelection(): void;
  clearInspectorDetails(): void;
  clearPreview(): void;
  isCurrentObjectDetailsLoad(requestId: number): boolean;
  isPreviewOverlayOpen(): boolean;
  shouldIgnoreHistoryMouseNavigation(): boolean;
}

export function createBrowserCleanupActions({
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
  previewPopoverOpen,
  previewRequestOpen,
  setFocusedRowId,
  setInspector,
  setObjectDetailsRequest,
  setPreview,
  setSelectedIndexAnchor,
}: BrowserCleanupActionsOptions): BrowserCleanupActions {
  const objectDetails = createBrowserObjectDetailsCleanupActions({
    beginObjectDetailsRequest,
    invalidateObjectDetailsRequest,
    isCurrentObjectDetailsRequest,
    setInspector,
    setObjectDetailsRequest,
  });
  const preview = createBrowserPreviewCleanupActions({ setPreview });
  const selection = createBrowserSelectionCleanupActions({
    clearInspectorDetails: objectDetails.clearInspectorDetails,
    clearPreview: preview.clearPreview,
    closeContextMenus,
    invalidateDirectJumpRequest,
    invalidateLoadAllRequest,
    invalidatePageListRequest,
    setFocusedRowId,
    setSelectedIndexAnchor,
  });
  const overlayGuards = createBrowserOverlayCleanupGuards({
    bucketContextMenuOpen,
    contextMenuOpen,
    dialogOpen,
    paletteOpen,
    previewOpen,
    previewPopoverOpen,
    previewRequestOpen,
  });

  return {
    ...objectDetails,
    ...selection,
    ...preview,
    ...overlayGuards,
  };
}
