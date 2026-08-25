import { estimateLoadAll } from "../../../../shared/modelPlans.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import { getFilterDraftValue } from "../../state/filterDraftStore.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { userActionErrorMessage } from "../state/appErrorState.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import { continueLoadAllRows } from "./loadAllContinuationRunner.js";
import { stopForStaleLoadAllSource } from "./loadAllRunnerGuards.js";
import {
  cancelingLoadAllObjectPage,
  loadAllCancelFailureObjectPage,
  staleLoadAllObjectPage,
} from "./loadAllStatusState.js";
import type {
  LoadAllActions,
  LoadAllReason,
  LoadAllRunnerDependencies,
  LoadAllSort,
} from "./loadAllTypes.js";

export function createLoadAllActions({
  api,
  latestDialog,
  latestPage,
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
    latestPage,
    loadAllRequests,
    isRowSoftCeilingReached,
    latestActiveTab,
    openRowSoftCeilingDialog,
    setObjectPage,
    updateVisibleBucketStatus,
  };
  const cancelLoadAllRows = createCancelLoadAllAction({ api, loadAllRequests, setObjectPage });
  const confirmLoadAll = createConfirmLoadAllAction({
    latestDialog,
    runnerDependencies,
    setDialog,
    updateViewState,
  });
  const requestLoadAll = createRequestLoadAllAction({ latestActiveTab, latestPage, setDialog });

  return {
    cancelLoadAllRows,
    confirmLoadAll,
    requestLoadAll,
  };
}

interface LoadAllCancelActionOptions {
  api: Pick<LoadAllActionApi, "cancelListPrefixRequest">;
  loadAllRequests: LoadAllRunnerDependencies["loadAllRequests"];
  setObjectPage: LoadAllRunnerDependencies["setObjectPage"];
}

function createCancelLoadAllAction({
  api,
  loadAllRequests,
  setObjectPage,
}: LoadAllCancelActionOptions) {
  return function cancelLoadAllRows(): void {
    const cancelState = loadAllRequests.cancelLoadAllRequest();
    if (!cancelState) {
      return;
    }
    if (cancelState.requestId) {
      void cancelListPrefixRequest(api, setObjectPage, cancelState.requestId, "Cancel load all");
    }
    setObjectPage(cancelingLoadAllObjectPage);
  };
}

async function cancelListPrefixRequest(
  api: Pick<LoadAllActionApi, "cancelListPrefixRequest">,
  setObjectPage: LoadAllRunnerDependencies["setObjectPage"],
  requestId: string,
  label: string,
): Promise<void> {
  try {
    await api.cancelListPrefixRequest(requestId);
  } catch (error) {
    setObjectPage((current) =>
      loadAllCancelFailureObjectPage(current, label, userActionErrorMessage(error)),
    );
  }
}

interface LoadAllConfirmActionOptions {
  latestDialog(): DialogState;
  runnerDependencies: LoadAllRunnerDependencies;
  setDialog(update: DialogStateUpdater): void;
  updateViewState(patch: Partial<BrowseTabState>, failureLabel: string): Promise<boolean>;
}

function createConfirmLoadAllAction({
  latestDialog,
  runnerDependencies,
  setDialog,
  updateViewState,
}: LoadAllConfirmActionOptions) {
  return async function confirmLoadAll(): Promise<void> {
    const intent = latestDialog();
    if (intent.kind !== "load-all") {
      return;
    }
    setDialog({ kind: "none" });
    if (!isActiveDialogSource(runnerDependencies.latestActiveTab(), intent.source)) {
      showStaleLoadAllStatus(runnerDependencies);
      return;
    }
    const loaded = await runLoadAllRows(intent.source, runnerDependencies);
    if (loaded && intent.sort) {
      if (!isActiveDialogSource(runnerDependencies.latestActiveTab(), intent.source)) {
        showStaleLoadAllStatus(runnerDependencies);
        return;
      }
      await updateViewState({ sort: { ...intent.sort, complete: true } }, "Sort update failed");
    }
  };
}

function showStaleLoadAllStatus({ setObjectPage }: LoadAllRunnerDependencies): void {
  setObjectPage(staleLoadAllObjectPage);
}

interface LoadAllRequestActionOptions {
  latestActiveTab(): BrowseTabState | undefined;
  latestPage(): ObjectPageState;
  setDialog(update: DialogStateUpdater): void;
}

function createRequestLoadAllAction({
  latestActiveTab,
  latestPage,
  setDialog,
}: LoadAllRequestActionOptions) {
  return function requestLoadAll(reason: LoadAllReason = "manual", sort?: LoadAllSort): void {
    const activeTab = latestActiveTab();
    const page = latestPage();
    const source = dialogSourceFromTab(activeTab);
    if (!source || !page.isTruncated) {
      return;
    }
    setDialog({
      kind: "load-all",
      source,
      reason,
      estimate: estimateLoadAll(page.rows.length, page.isTruncated),
      filterText: getFilterDraftValue(activeTab?.id) ?? activeTab?.filterText ?? "",
      loadedCount: page.rows.length,
      sort,
    });
  };
}

export type LoadAllActionApi = LoadAllRunnerDependencies["api"] & {
  cancelListPrefixRequest(requestId: string): Promise<void>;
};

export interface LoadAllActionRunnerOptions extends Omit<LoadAllRunnerDependencies, "api"> {
  api: LoadAllActionApi;
  latestDialog(): DialogState;
  setDialog(update: DialogStateUpdater): void;
  updateViewState(patch: Partial<BrowseTabState>, failureLabel: string): Promise<boolean>;
}

export async function runLoadAllRows(
  source: DialogSource,
  dependencies: LoadAllRunnerDependencies,
): Promise<boolean> {
  if (stopForStaleLoadAllSource(source, dependencies)) {
    return false;
  }
  const page = dependencies.latestPage();
  if (!page.continuationToken || page.loading) {
    return !page.isTruncated;
  }
  return continueLoadAllRows(source, dependencies);
}
