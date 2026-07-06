import {
  createConnectionRemovalActions,
  type ConnectionRemovalActionRunnerOptions,
  type ConnectionRemovalActions,
} from "./connectionRemovalActionRunner.js";

type ConnectionRemovalActionsOptions = ConnectionRemovalActionRunnerOptions;

export type { ConnectionRemovalActions } from "./connectionRemovalActionRunner.js";

export function useConnectionRemovalActions({
  activeTab,
  api,
  dialog,
  applyConfigSnapshot,
  applySnapshot,
  cleanupActions,
  invalidateBucketListRequest,
  latestActiveTab,
  latestSnapshot,
  selectConnection,
  setBuckets,
  setDialog,
  setObjectPage,
  updateActiveTab,
}: ConnectionRemovalActionsOptions): ConnectionRemovalActions {
  return createConnectionRemovalActions({
    activeTab,
    api,
    applyConfigSnapshot,
    applySnapshot,
    cleanupActions,
    dialog,
    invalidateBucketListRequest,
    latestActiveTab,
    latestSnapshot,
    selectConnection,
    setBuckets,
    setDialog,
    setObjectPage,
    updateActiveTab,
  });
}
