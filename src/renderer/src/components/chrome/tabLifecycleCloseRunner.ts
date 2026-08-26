import type { AppState, BrowseTabState } from "../../../../shared/types.js";
import type { ConnectionSelectionSource } from "../../state/dialogSources.js";
import {
  connectionDialogSourceFromTab,
  connectionSelectionSourceFromTab,
} from "../../state/dialogSourceFactories.js";
import type { TabLifecycleActionsOptions } from "./tabLifecycleActionTypes.js";
import {
  closedActiveTabObjectPageState,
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

export type TabLifecycleActiveCloseCompletionOptions = Pick<
  TabLifecycleActionsOptions,
  | "cleanupActions"
  | "focusActions"
  | "loadBuckets"
  | "refreshPrefix"
  | "setBuckets"
  | "setObjectPage"
  | "setPreview"
>;

export async function completeActiveTabClose(
  next: BrowseTabState | undefined,
  {
    cleanupActions,
    focusActions,
    loadBuckets,
    refreshPrefix,
    setBuckets,
    setObjectPage,
    setPreview,
  }: TabLifecycleActiveCloseCompletionOptions,
): Promise<void> {
  cleanupActions.clearInspectorDetails();
  setPreview(undefined);
  focusActions.setSelectedIndexAnchor(undefined);
  focusActions.setFocusedRowId(undefined);
  focusActions.setNavigationRowId(undefined);
  if (next?.connectionId) {
    void loadBuckets(next.connectionId, { source: connectionDialogSourceFromTab(next) });
  } else {
    setBuckets([]);
  }
  if (next?.connectionId && next.bucket) {
    await refreshPrefix(next);
    return;
  }
  setObjectPage(closedActiveTabObjectPageState(next));
}

export interface TabLifecycleCloseContext {
  activeBeforeClose?: BrowseTabState;
  closingActiveTab: boolean;
  source?: ConnectionSelectionSource;
}

export function tabLifecycleCloseContext(
  tabToClose: BrowseTabState,
  activeBeforeClose?: BrowseTabState,
): TabLifecycleCloseContext {
  const closingActiveTab = activeBeforeClose?.id === tabToClose.id;
  return {
    activeBeforeClose,
    closingActiveTab,
    source: closingActiveTab ? connectionSelectionSourceFromTab(tabToClose) : undefined,
  };
}
