import type { AppState, BrowseTabState } from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { isActiveConnectionSelectionSource } from "../../state/dialogSourceActiveGuards.js";
import { connectionSelectionSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { ConnectionRemovalActionRunnerOptions } from "./connectionRemovalActionTypes.js";
import {
  connectionRemovalCleanupFailedStatus,
  STALE_CONNECTION_REMOVAL_CLEANUP_STATUS,
} from "./connectionRemovalStatusState.js";

type ActiveCleanupOptions = Pick<
  ConnectionRemovalActionRunnerOptions,
  | "activeTab"
  | "applySnapshot"
  | "cleanupActions"
  | "invalidateBucketListRequest"
  | "latestActiveTab"
  | "latestSnapshot"
  | "setBuckets"
  | "setObjectPage"
  | "updateActiveTab"
>;

export async function clearActiveConnectionSelection({
  activeTab,
  applySnapshot,
  cleanupActions,
  invalidateBucketListRequest,
  latestActiveTab,
  latestSnapshot,
  setBuckets,
  setObjectPage,
  updateActiveTab,
}: ActiveCleanupOptions): Promise<void> {
  const reset = clearedConnectionSelectionPatch();
  let status = "Choose a connection.";
  const source = connectionSelectionSourceFromTab(activeTab);
  try {
    const updated = await updateActiveTab(reset, source ? { source } : {});
    if (!updated) {
      return;
    }
  } catch (error) {
    if (source && !isActiveConnectionSelectionSource(latestActiveTab(), source)) {
      setObjectPage((current) => ({
        ...current,
        loading: false,
        status: STALE_CONNECTION_REMOVAL_CLEANUP_STATUS,
      }));
      return;
    }
    status = connectionRemovalCleanupFailedStatus(error);
    const currentSnapshot = latestSnapshot();
    if (currentSnapshot) {
      applySnapshot({
        ...currentSnapshot,
        state: appStateWithClearedActiveTab(currentSnapshot.state, reset),
      });
    }
  }
  invalidateBucketListRequest();
  cleanupActions.clearBrowserSelection();
  setBuckets([]);
  setObjectPage(clearedConnectionObjectPage(status));
}

export function clearedConnectionSelectionPatch(): Partial<BrowseTabState> {
  return {
    connectionId: undefined,
    bucket: undefined,
    prefix: "",
    filterText: "",
    sort: undefined,
    selectedKeys: [],
    selectedRowIds: [],
    loaded: false,
    historyBack: [],
    historyForward: [],
  };
}

export function appStateWithClearedActiveTab(
  state: AppState,
  patch: Partial<BrowseTabState>,
): AppState {
  return {
    ...state,
    tabs: state.tabs.map((item) => (item.id === state.activeTabId ? { ...item, ...patch } : item)),
  };
}

export function clearedConnectionObjectPage(status: string): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status,
    fullyLoaded: false,
  };
}
