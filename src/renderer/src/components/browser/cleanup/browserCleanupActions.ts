import type { HeadObjectDetails, PreviewResult } from "../../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../../state/objectDetailsStore.js";
import type {
  ObjectDetailsRequestState,
  RequestUpdater,
} from "../../../state/requestLifecycleStore.js";
import { createBrowserObjectDetailsCleanupActions } from "./browserObjectDetailsCleanupActions.js";

export interface BrowserCleanupActionsOptions {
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
  previewPopoverOpen(): boolean;
  previewRequestOpen(): boolean;
  setFocusedRowId(rowId: string | undefined): void;
  setNavigationRowId(rowId: string | undefined): void;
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
  setNavigationRowId,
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
    setNavigationRowId,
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

export interface BrowserOverlayCleanupGuardsOptions {
  bucketContextMenuOpen(): boolean;
  contextMenuOpen(): boolean;
  dialogOpen(): boolean;
  paletteOpen(): boolean;
  previewOpen(): boolean;
  previewPopoverOpen(): boolean;
  previewRequestOpen(): boolean;
}

export interface BrowserOverlayCleanupGuards {
  isPreviewOverlayOpen(): boolean;
  shouldIgnoreHistoryMouseNavigation(): boolean;
}

export function createBrowserOverlayCleanupGuards({
  bucketContextMenuOpen,
  contextMenuOpen,
  dialogOpen,
  paletteOpen,
  previewOpen,
  previewPopoverOpen,
  previewRequestOpen,
}: BrowserOverlayCleanupGuardsOptions): BrowserOverlayCleanupGuards {
  function isPreviewOverlayOpen(): boolean {
    return Boolean(previewOpen() || previewRequestOpen() || previewPopoverOpen());
  }

  function shouldIgnoreHistoryMouseNavigation(): boolean {
    return (
      dialogOpen() ||
      paletteOpen() ||
      contextMenuOpen() ||
      bucketContextMenuOpen() ||
      isPreviewOverlayOpen()
    );
  }

  return {
    isPreviewOverlayOpen,
    shouldIgnoreHistoryMouseNavigation,
  };
}

export interface BrowserSelectionCleanupActionsOptions {
  clearInspectorDetails(): void;
  clearPreview(): void;
  closeContextMenus(): void;
  invalidateDirectJumpRequest(): void;
  invalidateLoadAllRequest(): void;
  invalidatePageListRequest(): void;
  setFocusedRowId(rowId: string | undefined): void;
  setNavigationRowId(rowId: string | undefined): void;
  setSelectedIndexAnchor(index: number | undefined): void;
}

export interface BrowserSelectionCleanupActions {
  clearBrowserSelection(): void;
}

export function createBrowserSelectionCleanupActions({
  clearInspectorDetails,
  clearPreview,
  closeContextMenus,
  invalidateDirectJumpRequest,
  invalidateLoadAllRequest,
  invalidatePageListRequest,
  setFocusedRowId,
  setNavigationRowId,
  setSelectedIndexAnchor,
}: BrowserSelectionCleanupActionsOptions): BrowserSelectionCleanupActions {
  function clearBrowserSelection(): void {
    invalidateDirectJumpRequest();
    invalidatePageListRequest();
    invalidateLoadAllRequest();
    clearInspectorDetails();
    clearPreview();
    setSelectedIndexAnchor(undefined);
    setFocusedRowId(undefined);
    setNavigationRowId(undefined);
    closeContextMenus();
  }

  return { clearBrowserSelection };
}

export interface BrowserPreviewCleanupActionsOptions {
  setPreview(update: ObjectDetailsUpdater<PreviewResult>): void;
}

export interface BrowserPreviewCleanupActions {
  clearPreview(): void;
}

function createBrowserPreviewCleanupActions({
  setPreview,
}: BrowserPreviewCleanupActionsOptions): BrowserPreviewCleanupActions {
  function clearPreview(): void {
    setPreview(undefined);
  }

  return { clearPreview };
}
