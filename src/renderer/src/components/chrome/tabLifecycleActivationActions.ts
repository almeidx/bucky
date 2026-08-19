import type { BrowseTabState } from "../../../../shared/types.js";
import type { TabLifecycleActions, TabLifecycleActionsOptions } from "./tabLifecycleActionTypes.js";
import { runTabActivation } from "./tabLifecycleActivationRunner.js";

export function createTabLifecycleActivationActions({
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
}: TabLifecycleActionsOptions): Pick<TabLifecycleActions, "activateTab"> {
  async function activateTab(tab: BrowseTabState): Promise<void> {
    await runTabActivation(tab, {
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
    });
  }

  return { activateTab };
}
