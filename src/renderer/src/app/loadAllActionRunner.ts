import { createCancelLoadAllAction } from "./loadAllCancelActions.js";
import { createConfirmLoadAllAction } from "./loadAllConfirmActions.js";
import { createRequestLoadAllAction } from "./loadAllRequestActions.js";
import type { LoadAllActionRunnerOptions } from "./loadAllActionTypes.js";
import type { LoadAllActions, LoadAllRunnerDependencies } from "./loadAllTypes.js";

export type { LoadAllActionApi, LoadAllActionRunnerOptions } from "./loadAllActionTypes.js";

export function createLoadAllActions({
  activeTab,
  api,
  dialog,
  page,
  loadAllRequests,
  isRowSoftCeilingReached,
  latestActiveTab,
  openRowSoftCeilingDialog,
  setDialog,
  setObjectPage,
  updateViewState,
  updateVisibleBucketStatus,
}: LoadAllActionRunnerOptions): LoadAllActions {
  const runnerDependencies: LoadAllRunnerDependencies = {
    api,
    page,
    loadAllRequests,
    isRowSoftCeilingReached,
    latestActiveTab,
    openRowSoftCeilingDialog,
    setObjectPage,
    updateVisibleBucketStatus,
  };
  const cancelLoadAllRows = createCancelLoadAllAction({ api, loadAllRequests, setObjectPage });
  const confirmLoadAll = createConfirmLoadAllAction({
    dialog,
    runnerDependencies,
    setDialog,
    updateViewState,
  });
  const requestLoadAll = createRequestLoadAllAction({ activeTab, page, setDialog });

  return {
    cancelLoadAllRows,
    confirmLoadAll,
    requestLoadAll,
  };
}
