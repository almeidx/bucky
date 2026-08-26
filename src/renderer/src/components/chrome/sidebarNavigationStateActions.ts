import type { SidebarNavigationActionsOptions } from "./sidebarNavigationTypes.js";

type SidebarNavigationStateActionOptions = Pick<
  SidebarNavigationActionsOptions,
  | "cleanupActions"
  | "closeContextMenus"
  | "directJumpRequests"
  | "focusActions"
  | "invalidateBucketListRequest"
  | "loadAllRequests"
  | "pageListRequests"
  | "setPreview"
>;

export interface SidebarNavigationStateActions {
  clearSidebarNavigationState(): void;
  invalidateConnectionSelectionRequests(): void;
  invalidateSidebarContentRequests(): void;
}

export function createSidebarNavigationStateActions({
  cleanupActions,
  closeContextMenus,
  directJumpRequests,
  focusActions,
  invalidateBucketListRequest,
  loadAllRequests,
  pageListRequests,
  setPreview,
}: SidebarNavigationStateActionOptions): SidebarNavigationStateActions {
  function invalidateSidebarContentRequests(): void {
    directJumpRequests.invalidateDirectJumpRequest();
    pageListRequests.invalidatePageListRequest();
    loadAllRequests.invalidateLoadAllRequest();
  }

  function invalidateConnectionSelectionRequests(): void {
    invalidateSidebarContentRequests();
    invalidateBucketListRequest();
  }

  function clearSidebarNavigationState(): void {
    cleanupActions.clearInspectorDetails();
    setPreview(undefined);
    focusActions.setSelectedIndexAnchor(undefined);
    focusActions.setFocusedRowId(undefined);
    focusActions.setNavigationRowId(undefined);
    closeContextMenus();
  }

  return {
    clearSidebarNavigationState,
    invalidateConnectionSelectionRequests,
    invalidateSidebarContentRequests,
  };
}
