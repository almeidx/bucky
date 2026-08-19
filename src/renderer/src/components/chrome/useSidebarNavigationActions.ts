import { createSidebarNavigationActions } from "./sidebarNavigationActions.js";
import type {
  SidebarNavigationActions,
  SidebarNavigationActionsOptions,
} from "./sidebarNavigationTypes.js";
import { useSidebarBucketOpenActions } from "./useSidebarBucketOpenActions.js";

export type { SidebarNavigationActions } from "./sidebarNavigationTypes.js";

export function useSidebarNavigationActions(
  options: SidebarNavigationActionsOptions,
): SidebarNavigationActions {
  const { chooseBucket, clearSidebarNavigationState, selectConnection } =
    createSidebarNavigationActions(options);
  const bucketOpenActions = useSidebarBucketOpenActions({
    activeTab: options.activeTab,
    api: options.api,
    applySnapshot: options.applySnapshot,
    clearSidebarNavigationState,
    directJumpRequests: options.directJumpRequests,
    latestActiveTab: options.latestActiveTab,
    latestSnapshot: options.latestSnapshot,
    loadAllRequests: options.loadAllRequests,
    pageListRequests: options.pageListRequests,
    tabActivationRequests: options.tabActivationRequests,
    refreshPrefix: options.refreshPrefix,
    setObjectPage: options.setObjectPage,
    showBucketContextMenu: options.showBucketContextMenu,
  });

  return {
    chooseBucket,
    openBucketContextMenu: bucketOpenActions.openBucketContextMenu,
    openBucketFromAuxClick: bucketOpenActions.openBucketFromAuxClick,
    openBucketInNewTab: bucketOpenActions.openBucketInNewTab,
    selectConnection,
  };
}
