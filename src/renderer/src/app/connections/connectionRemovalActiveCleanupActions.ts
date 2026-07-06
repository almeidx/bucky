import {
  connectionSelectionSourceFromTab,
  isActiveConnectionSelectionSource,
} from "../../utils/appHelpers.js";
import {
  appStateWithClearedActiveTab,
  clearedConnectionObjectPage,
  clearedConnectionSelectionPatch,
} from "./connectionRemovalCleanupState.js";
import {
  STALE_CONNECTION_REMOVAL_CLEANUP_STATUS,
  connectionRemovalCleanupFailedStatus,
} from "./connectionRemovalStatusState.js";
import type { ConnectionRemovalActionRunnerOptions } from "./connectionRemovalActionTypes.js";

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
