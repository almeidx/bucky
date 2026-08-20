import { createDefaultTab } from "../../../../shared/modelDefaults.js";
import type { AppState } from "../../../../shared/types.js";
import { toast } from "sonner";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { isActiveConnectionSelectionSource } from "../../state/dialogSourceActiveGuards.js";
import { connectionSelectionSourceFromTab } from "../../state/dialogSourceFactories.js";
import { isTabActivationTargetInState } from "../../state/dialogSourceStateGuards.js";
import { areBrowseTabsSameLocation } from "../../state/dialogValueComparisons.js";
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
      const status = `New tab failed: ${userActionErrorMessage(error)}`;
      setObjectPage((current) => ({
        ...current,
        status,
      }));
      toast.error(status);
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
