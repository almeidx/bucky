import type { AppState } from "../../../../shared/types.js";
import { isActiveBucketSelectionSource } from "../../state/dialogSourceActiveGuards.js";
import { bucketSelectionSourceFromTab } from "../../state/dialogSourceFactories.js";
import { isActiveConnectionDialogSourceInState } from "../../state/dialogSourceStateGuards.js";
import {
  bucketSelectionFailedObjectPage,
  loadingBucketSelectionObjectPage,
  openingBucketSelectionObjectPage,
  staleBucketSelectionObjectPage,
} from "./sidebarNavigationObjectPageState.js";
import { bucketRootTabForSelection } from "./sidebarNavigationTabBuilders.js";
import type {
  BucketSelectionOptions,
  SidebarNavigationActionsOptions,
} from "./sidebarNavigationTypes.js";
import type { SidebarNavigationStateActions } from "./sidebarNavigationStateActions.js";

type SidebarBucketSelectionOptions = Pick<
  SidebarNavigationActionsOptions,
  | "api"
  | "applySnapshot"
  | "latestActiveTab"
  | "latestSnapshot"
  | "refreshPrefix"
  | "setObjectPage"
  | "setOpeningBucket"
  | "tabActivationRequests"
> & {
  stateActions: SidebarNavigationStateActions;
};

export function createSidebarBucketSelectionActions({
  api,
  applySnapshot,
  latestActiveTab,
  latestSnapshot,
  refreshPrefix,
  setObjectPage,
  setOpeningBucket,
  stateActions,
  tabActivationRequests,
}: SidebarBucketSelectionOptions): {
  chooseBucket(bucket: string, options?: BucketSelectionOptions): Promise<void>;
} {
  async function chooseBucket(bucket: string, options?: BucketSelectionOptions): Promise<void> {
    const activeTab = latestActiveTab();
    const source = bucketSelectionSourceFromTab(activeTab);
    if (!source || !activeTab) {
      return;
    }
    const requestId = tabActivationRequests.beginTabActivationRequest();
    const openingTarget = { bucket, connectionId: source.connectionId, tabId: source.tabId };
    const clearOpeningBucket = (): void => {
      setOpeningBucket((current) => (current === openingTarget ? undefined : current));
    };
    stateActions.invalidateSidebarContentRequests();
    setOpeningBucket(openingTarget);
    setObjectPage(openingBucketSelectionObjectPage);
    const nextTab = bucketRootTabForSelection(activeTab, bucket);
    let state: AppState;
    try {
      state = await api.updateTab(nextTab);
    } catch (error) {
      if (tabActivationRequests.isCurrentTabActivationRequest(requestId)) {
        setObjectPage((current) => bucketSelectionFailedObjectPage(current, error));
      }
      clearOpeningBucket();
      return;
    }
    if (!tabActivationRequests.isCurrentTabActivationRequest(requestId)) {
      clearOpeningBucket();
      return;
    }
    const latestTab = latestActiveTab();
    if (
      (!isActiveBucketSelectionSource(latestTab, source) &&
        !isAppliedBucketSelectionTarget(latestTab, source.tabId, source.connectionId, bucket)) ||
      !isActiveConnectionDialogSourceInState(state, source)
    ) {
      setObjectPage(staleBucketSelectionObjectPage);
      clearOpeningBucket();
      return;
    }
    const tab = state.tabs.find((item) => item.id === source.tabId);
    if (tab?.connectionId) {
      setObjectPage(loadingBucketSelectionObjectPage());
    }
    const currentSnapshot = latestSnapshot();
    if (currentSnapshot) {
      applySnapshot({ ...currentSnapshot, state });
    }
    stateActions.clearSidebarNavigationState();
    clearOpeningBucket();
    options?.onAccepted?.();
    if (tab?.connectionId) {
      await refreshPrefix(bucketRootTabForSelection(tab, bucket));
    }
  }

  return { chooseBucket };
}

function isAppliedBucketSelectionTarget(
  tab: ReturnType<SidebarBucketSelectionOptions["latestActiveTab"]>,
  tabId: AppState["activeTabId"],
  connectionId: NonNullable<
    ReturnType<SidebarNavigationActionsOptions["latestActiveTab"]>
  >["connectionId"],
  bucket: string,
): boolean {
  if (!tab) {
    return false;
  }
  return (
    tab.id === tabId &&
    tab.connectionId === connectionId &&
    tab.bucket === bucket &&
    tab.prefix === ""
  );
}
