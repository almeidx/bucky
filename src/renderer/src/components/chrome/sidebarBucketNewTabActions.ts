import type { AppState, BrowseTabState } from "../../../../shared/types.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { isActiveConnectionDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { connectionDialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import { isTabActivationTargetInState } from "../../state/dialogSourceStateGuards.js";
import { areBrowseTabsSameLocation } from "../../state/dialogValueComparisons.js";
import type {
  SidebarBucketOpenActionOptions,
  SidebarBucketOpenActions,
} from "./sidebarBucketOpenActionTypes.js";
import { loadingBucketSelectionObjectPage } from "./sidebarNavigationObjectPageState.js";
import { newBucketRootTab } from "./sidebarNavigationTabBuilders.js";
import { STALE_TAB_ACTIVATION_STATUS } from "./tabLifecycleActionTypes.js";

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

export function bucketNewTabForSource(
  source: ConnectionDialogSource,
  bucket: string,
): BrowseTabState {
  return newBucketRootTab(source.connectionId, bucket);
}

function isCurrentBucketNewTabActivation({
  activeTab,
  source,
  state,
  target,
}: {
  activeTab: BrowseTabState | undefined;
  source: ConnectionDialogSource;
  state: AppState;
  target: BrowseTabState;
}): boolean {
  return (
    (isActiveConnectionDialogSource(activeTab, source) ||
      areBrowseTabsSameLocation(activeTab, target)) &&
    isTabActivationTargetInState(state, target)
  );
}

export function bucketNewTabFailedObjectPage(
  current: ObjectPageState,
  error: unknown,
): ObjectPageState {
  return {
    ...current,
    status: `Open bucket in new tab failed: ${userActionErrorMessage(error)}`,
  };
}

export function openingBucketNewTabObjectPage(
  current: ObjectPageState,
  bucket: string,
): ObjectPageState {
  return {
    ...current,
    status: `Opening s3://${bucket}/ in a new tab.`,
  };
}

export function staleBucketNewTabObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    loading: false,
    status: STALE_TAB_ACTIVATION_STATUS,
  };
}
