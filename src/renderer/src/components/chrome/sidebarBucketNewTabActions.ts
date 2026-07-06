import type { AppState } from "../../../../shared/types.js";
import { connectionDialogSourceFromTab } from "../../utils/appHelpers.js";
import {
  bucketNewTabForSource,
  isCurrentBucketNewTabActivation,
} from "./sidebarBucketOpenNewTabState.js";
import {
  bucketNewTabFailedObjectPage,
  staleBucketNewTabObjectPage,
} from "./sidebarBucketOpenObjectPageState.js";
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
    const nextTab = bucketNewTabForSource(source, bucket);
    let state: AppState;
    try {
      state = await api.updateTab(nextTab);
    } catch (error) {
      setObjectPage((current) => bucketNewTabFailedObjectPage(current, error));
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
    const currentSnapshot = latestSnapshot();
    if (currentSnapshot) {
      applySnapshot({ ...currentSnapshot, state });
    }
    clearSidebarNavigationState();
    await refreshPrefix(nextTab);
  };
}
