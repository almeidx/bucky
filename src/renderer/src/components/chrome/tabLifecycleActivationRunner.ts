import type { AppState, BrowseTabState } from "../../../../shared/types.js";
import { connectionSelectionSourceFromTab } from "../../state/dialogSourceFactories.js";
import { completeTabActivation } from "./tabLifecycleActivationCompletion.js";
import type { TabLifecycleActionsOptions } from "./tabLifecycleActionTypes.js";
import {
  activateTabFailureStatus,
  isStaleActivationResponse,
  staleTabActivationObjectPageState,
} from "./tabLifecycleActivationState.js";

export type TabLifecycleActivationRunnerOptions = Pick<
  TabLifecycleActionsOptions,
  | "activeTab"
  | "api"
  | "applySnapshot"
  | "closeContextMenus"
  | "cleanupActions"
  | "focusActions"
  | "invalidateBucketListRequest"
  | "latestActiveTab"
  | "latestSnapshot"
  | "loadBuckets"
  | "refreshPrefix"
  | "setBuckets"
  | "setObjectPage"
  | "setOpeningBucket"
  | "setPreview"
  | "tabActivationRequests"
>;

export async function runTabActivation(
  tab: BrowseTabState,
  {
    activeTab,
    api,
    applySnapshot,
    closeContextMenus,
    cleanupActions,
    focusActions,
    invalidateBucketListRequest,
    latestActiveTab,
    latestSnapshot,
    loadBuckets,
    refreshPrefix,
    setBuckets,
    setObjectPage,
    setOpeningBucket,
    setPreview,
    tabActivationRequests,
  }: TabLifecycleActivationRunnerOptions,
): Promise<void> {
  const source = connectionSelectionSourceFromTab(activeTab);
  const requestId = tabActivationRequests.beginTabActivationRequest();
  setOpeningBucket(undefined);
  invalidateBucketListRequest();
  let state: AppState;
  try {
    state = await api.updateTab(tab);
  } catch (error) {
    if (tabActivationRequests.isCurrentTabActivationRequest(requestId)) {
      setObjectPage((current) => ({
        ...current,
        status: activateTabFailureStatus(error),
      }));
    }
    return;
  }
  if (!tabActivationRequests.isCurrentTabActivationRequest(requestId)) {
    return;
  }
  if (
    isStaleActivationResponse({
      activeTab: latestActiveTab(),
      source,
      state,
      target: tab,
    })
  ) {
    setObjectPage(staleTabActivationObjectPageState);
    return;
  }
  const currentSnapshot = latestSnapshot();
  if (currentSnapshot) {
    applySnapshot({ ...currentSnapshot, state });
  }
  await completeTabActivation(tab, {
    cleanupActions,
    closeContextMenus,
    focusActions,
    loadBuckets,
    refreshPrefix,
    setBuckets,
    setObjectPage,
    setPreview,
  });
}
