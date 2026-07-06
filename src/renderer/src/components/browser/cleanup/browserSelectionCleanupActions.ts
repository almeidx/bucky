export interface BrowserSelectionCleanupActionsOptions {
  clearInspectorDetails(): void;
  clearPreview(): void;
  closeContextMenus(): void;
  invalidateDirectJumpRequest(): void;
  invalidateLoadAllRequest(): void;
  invalidatePageListRequest(): void;
  setFocusedRowId(rowId: string | undefined): void;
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
    closeContextMenus();
  }

  return { clearBrowserSelection };
}
