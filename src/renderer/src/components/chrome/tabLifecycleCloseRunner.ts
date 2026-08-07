import type { AppState, BrowseTabState } from "../../../../shared/types.js";
import { completeActiveTabClose } from "./tabLifecycleActiveCloseCompletion.js";
import type { TabLifecycleActionsOptions } from "./tabLifecycleActionTypes.js";
import { tabLifecycleCloseContext } from "./tabLifecycleCloseContext.js";
import {
  closeTabFailureStatus,
  isStaleCloseResponse,
  staleTabLifecycleObjectPageState,
} from "./tabLifecycleCloseState.js";

export type TabLifecycleCloseRunnerOptions = Pick<
  TabLifecycleActionsOptions,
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
  | "setPreview"
>;

export async function runTabClose(
  tabToClose: BrowseTabState,
  {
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
  }: TabLifecycleCloseRunnerOptions,
): Promise<void> {
  const closeContext = tabLifecycleCloseContext(tabToClose, latestActiveTab());
  invalidateBucketListRequest();
  let state: AppState;
  try {
    state = await api.closeTab(tabToClose.id);
  } catch (error) {
    setObjectPage((current) => ({
      ...current,
      status: closeTabFailureStatus(error),
    }));
    return;
  }
  const activeAfterClose = latestActiveTab();
  const responseActiveTab = state.tabs.find((item) => item.id === state.activeTabId);
  if (
    isStaleCloseResponse({
      activeAfterClose,
      responseActiveTab,
      ...closeContext,
    })
  ) {
    setObjectPage(staleTabLifecycleObjectPageState);
    return;
  }
  const currentSnapshot = latestSnapshot();
  if (currentSnapshot) {
    applySnapshot({ ...currentSnapshot, state });
  }
  closeContextMenus();
  if (!closeContext.closingActiveTab) {
    return;
  }
  await completeActiveTabClose(responseActiveTab, {
    cleanupActions,
    focusActions,
    loadBuckets,
    refreshPrefix,
    setBuckets,
    setObjectPage,
    setPreview,
  });
}
