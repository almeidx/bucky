import type { AppState } from "../../../../shared/types.js";
import {
  bucketSelectionSourceFromTab,
  isActiveBucketSelectionSource,
  isActiveConnectionDialogSourceInState,
} from "../../utils/appHelpers.js";
import {
  bucketSelectionFailedObjectPage,
  loadingBucketSelectionObjectPage,
  staleBucketSelectionObjectPage,
} from "./sidebarNavigationObjectPageState.js";
import { bucketRootTabForSelection } from "./sidebarNavigationTabBuilders.js";
import type { SidebarNavigationActionsOptions } from "./sidebarNavigationTypes.js";
import type { SidebarNavigationStateActions } from "./sidebarNavigationStateActions.js";

type SidebarBucketSelectionOptions = Pick<
  SidebarNavigationActionsOptions,
  | "activeTab"
  | "api"
  | "applySnapshot"
  | "latestActiveTab"
  | "latestSnapshot"
  | "refreshPrefix"
  | "setObjectPage"
> & {
  stateActions: SidebarNavigationStateActions;
};

export function createSidebarBucketSelectionActions({
  activeTab,
  api,
  applySnapshot,
  latestActiveTab,
  latestSnapshot,
  refreshPrefix,
  setObjectPage,
  stateActions,
}: SidebarBucketSelectionOptions): {
  chooseBucket(bucket: string): Promise<void>;
} {
  async function chooseBucket(bucket: string): Promise<void> {
    const source = bucketSelectionSourceFromTab(activeTab);
    if (!source || !activeTab) {
      return;
    }
    stateActions.invalidateSidebarContentRequests();
    const nextTab = bucketRootTabForSelection(activeTab, bucket);
    let state: AppState;
    try {
      state = await api.updateTab(nextTab);
    } catch (error) {
      setObjectPage((current) => bucketSelectionFailedObjectPage(current, error));
      return;
    }
    const latestTab = latestActiveTab();
    if (
      (!isActiveBucketSelectionSource(latestTab, source) &&
        !isAppliedBucketSelectionTarget(latestTab, source.tabId, source.connectionId, bucket)) ||
      !isActiveConnectionDialogSourceInState(state, source)
    ) {
      setObjectPage(staleBucketSelectionObjectPage);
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
    if (tab?.connectionId) {
      await refreshPrefix(bucketRootTabForSelection(tab, bucket));
    }
  }

  return { chooseBucket };
}

function isAppliedBucketSelectionTarget(
  tab: ReturnType<SidebarBucketSelectionOptions["latestActiveTab"]>,
  tabId: AppState["activeTabId"],
  connectionId: NonNullable<SidebarNavigationActionsOptions["activeTab"]>["connectionId"],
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
