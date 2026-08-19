import { createSidebarBucketSelectionActions } from "./sidebarBucketSelectionActions.js";
import { createSidebarConnectionSelectionActions } from "./sidebarConnectionSelectionActions.js";
import { createSidebarNavigationStateActions } from "./sidebarNavigationStateActions.js";
import type {
  SidebarNavigationActions,
  SidebarNavigationActionsOptions,
} from "./sidebarNavigationTypes.js";

export interface SidebarSelectionActions extends Pick<
  SidebarNavigationActions,
  "chooseBucket" | "selectConnection"
> {
  clearSidebarNavigationState(): void;
}

export function createSidebarNavigationActions({
  activeTab,
  api,
  applySnapshot,
  closeContextMenus,
  cleanupActions,
  directJumpRequests,
  focusActions,
  invalidateBucketListRequest,
  latestActiveTab,
  latestSnapshot,
  loadAllRequests,
  loadBuckets,
  pageListRequests,
  refreshPrefix,
  setBuckets,
  setObjectPage,
  setPreview,
  setSwitchingConnectionId,
  tabActivationRequests,
}: SidebarNavigationActionsOptions): SidebarSelectionActions {
  const stateActions = createSidebarNavigationStateActions({
    cleanupActions,
    closeContextMenus,
    directJumpRequests,
    focusActions,
    invalidateBucketListRequest,
    loadAllRequests,
    pageListRequests,
    setPreview,
  });
  const { selectConnection } = createSidebarConnectionSelectionActions({
    activeTab,
    api,
    applySnapshot,
    latestActiveTab,
    latestSnapshot,
    loadBuckets,
    setBuckets,
    setObjectPage,
    setSwitchingConnectionId,
    stateActions,
    tabActivationRequests,
  });
  const { chooseBucket } = createSidebarBucketSelectionActions({
    activeTab,
    api,
    applySnapshot,
    latestActiveTab,
    latestSnapshot,
    refreshPrefix,
    setObjectPage,
    stateActions,
  });

  return {
    chooseBucket,
    clearSidebarNavigationState: stateActions.clearSidebarNavigationState,
    selectConnection,
  };
}
