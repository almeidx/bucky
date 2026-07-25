import { createDefaultTab } from "../../../../shared/model.js";
import type { AppState } from "../../../../shared/types.js";
import {
  areBrowseTabsSameLocation,
  connectionSelectionSourceFromTab,
  isActiveConnectionSelectionSource,
  isTabActivationTargetInState,
  userActionErrorMessage,
} from "../../utils/appHelpers.js";
import {
  STALE_TAB_LIFECYCLE_STATUS,
  type TabLifecycleActions,
  type TabLifecycleActionsOptions,
} from "./tabLifecycleActionTypes.js";

export function createTabLifecycleOpenActions({
  activeTab,
  api,
  applySnapshot,
  cleanupActions,
  invalidateBucketListRequest,
  latestActiveTab,
  latestSnapshot,
  setBuckets,
  setObjectPage,
}: TabLifecycleActionsOptions): Pick<TabLifecycleActions, "openNewTab"> {
  async function openNewTab(): Promise<void> {
    const source = connectionSelectionSourceFromTab(activeTab);
    const next = createDefaultTab();
    invalidateBucketListRequest();
    let state: AppState;
    try {
      state = await api.updateTab(next);
    } catch (error) {
      setObjectPage((current) => ({
        ...current,
        status: `New tab failed: ${userActionErrorMessage(error)}`,
      }));
      return;
    }
    const currentActiveTab = latestActiveTab();
    if (
      (source &&
        !isActiveConnectionSelectionSource(currentActiveTab, source) &&
        !areBrowseTabsSameLocation(currentActiveTab, next)) ||
      !isTabActivationTargetInState(state, next)
    ) {
      setObjectPage((current) => ({
        ...current,
        loading: false,
        status: STALE_TAB_LIFECYCLE_STATUS,
      }));
      return;
    }
    const currentSnapshot = latestSnapshot();
    if (currentSnapshot) {
      applySnapshot({ ...currentSnapshot, state });
    }
    setBuckets([]);
    cleanupActions.clearBrowserSelection();
    setObjectPage({
      rows: [],
      isTruncated: false,
      loading: false,
      status: "Choose a connection.",
      fullyLoaded: false,
    });
  }

  return { openNewTab };
}
