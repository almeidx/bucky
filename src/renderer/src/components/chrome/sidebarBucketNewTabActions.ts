import type { AppState } from "../../../../shared/types.js";
import { connectionDialogSourceFromTab } from "../../utils/appHelpers.js";
import {
  bucketNewTabForSource,
  isCurrentBucketNewTabActivation,
} from "./sidebarBucketOpenNewTabState.js";
import {
  bucketNewTabFailedObjectPage,
  openingBucketNewTabObjectPage,
  staleBucketNewTabObjectPage,
} from "./sidebarBucketOpenObjectPageState.js";
import { loadingBucketSelectionObjectPage } from "./sidebarNavigationObjectPageState.js";
import type {
  SidebarBucketOpenActionOptions,
  SidebarBucketOpenActions,
} from "./sidebarBucketOpenActionTypes.js";

export function createOpenBucketInNewTab({
  activeTab,
  api,
  applySnapshot,
  clearSidebarNavigationState,
  directJumpRequests,
  latestActiveTab,
  latestSnapshot,
  loadAllRequests,
  pageListRequests,
  tabActivationRequests,
  refreshPrefix,
  setObjectPage,
}: SidebarBucketOpenActionOptions): SidebarBucketOpenActions["openBucketInNewTab"] {
  return async function openBucketInNewTab(bucket: string): Promise<void> {
    const source = connectionDialogSourceFromTab(activeTab);
    if (!source) {
      return;
    }
    directJumpRequests.invalidateDirectJumpRequest();
    pageListRequests.invalidatePageListRequest();
    loadAllRequests.invalidateLoadAllRequest();
    const requestId = tabActivationRequests.beginTabActivationRequest();
    const nextTab = bucketNewTabForSource(source, bucket);
    setObjectPage((current) => openingBucketNewTabObjectPage(current, bucket));
    let state: AppState;
    try {
      state = await api.updateTab(nextTab);
    } catch (error) {
      if (tabActivationRequests.isCurrentTabActivationRequest(requestId)) {
        setObjectPage((current) => bucketNewTabFailedObjectPage(current, error));
      }
      return;
    }
    if (!tabActivationRequests.isCurrentTabActivationRequest(requestId)) {
      return;
    }
    if (
      !isCurrentBucketNewTabActivation({
        activeTab: latestActiveTab(),
        source,
        state,
        target: nextTab,
      })
    ) {
      setObjectPage(staleBucketNewTabObjectPage);
      return;
    }
    setObjectPage(loadingBucketSelectionObjectPage());
    const currentSnapshot = latestSnapshot();
    if (currentSnapshot) {
      applySnapshot({ ...currentSnapshot, state });
    }
    clearSidebarNavigationState();
    await refreshPrefix(nextTab);
  };
}
