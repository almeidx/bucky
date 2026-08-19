import {
  type ConnectionRemovalActionRunnerOptions,
  type ConnectionRemovalActions,
} from "./connectionRemovalActionTypes.js";
import { createConfirmRemoveConnectionAction } from "./connectionRemovalConfirmationActions.js";
export type {
  ConnectionRemovalActionRunnerOptions,
  ConnectionRemovalActions,
  ConnectionRemovalApi,
} from "./connectionRemovalActionTypes.js";

type ConnectionRemovalActionsOptions = ConnectionRemovalActionRunnerOptions;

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

export function createConnectionRemovalActions(
  options: ConnectionRemovalActionRunnerOptions,
): ConnectionRemovalActions {
  return {
    confirmRemoveConnection: createConfirmRemoveConnectionAction(options),
  };
}
