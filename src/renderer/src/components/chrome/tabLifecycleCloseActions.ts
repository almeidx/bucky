import type { MouseEvent } from "react";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { TabLifecycleActions, TabLifecycleActionsOptions } from "./tabLifecycleActionTypes.js";
import { runTabClose } from "./tabLifecycleCloseRunner.js";

type TabLifecycleCloseActions = Pick<
  TabLifecycleActions,
  "closeActiveTab" | "closeTab" | "closeTabFromAuxClick"
>;

export function createTabLifecycleCloseActions({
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
  setPreview,
}: TabLifecycleActionsOptions): TabLifecycleCloseActions {
  async function closeTab(tabToClose: BrowseTabState): Promise<void> {
    await runTabClose(tabToClose, {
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
      setPreview,
    });
  }

  async function closeActiveTab(): Promise<void> {
    const tab = activeTab;
    if (!tab) {
      return;
    }
    await closeTab(tab);
  }

  function closeTabFromAuxClick(tabToClose: BrowseTabState, event: MouseEvent): void {
    if (event.button !== 1) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    void closeTab(tabToClose);
  }

  return { closeActiveTab, closeTab, closeTabFromAuxClick };
}
