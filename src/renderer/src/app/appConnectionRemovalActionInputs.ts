import type { AppConnectionActionBuilderOptions } from "./appConnectionActionTypes.js";
import type { useConnectionRemovalActions } from "./useConnectionRemovalActions.js";

type ConnectionRemovalOptions = Parameters<typeof useConnectionRemovalActions>[0];

export function buildConnectionRemovalOptions({
  activeTab,
  api,
  bucketActions,
  cleanupActions,
  dialog,
  setters,
  sidebarNavigationActions,
  snapshotActions,
  viewActions,
}: AppConnectionActionBuilderOptions): ConnectionRemovalOptions {
  return {
    activeTab,
    api,
    dialog,
    applyConfigSnapshot: snapshotActions.applyConfigSnapshot,
    applySnapshot: snapshotActions.applySnapshot,
    cleanupActions,
    invalidateBucketListRequest: bucketActions.invalidateBucketListRequest,
    latestActiveTab: snapshotActions.latestActiveTab,
    latestSnapshot: snapshotActions.latestSnapshot,
    selectConnection: sidebarNavigationActions.selectConnection,
    setBuckets: setters.setBuckets,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
    updateActiveTab: viewActions.updateActiveTab,
  };
}
