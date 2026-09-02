import type { BuckyApi } from "../../../../../preload/api.js";
import { createDefaultTab } from "../../../../../shared/modelDefaults.js";
import type { AppState, BrowseTabState } from "../../../../../shared/types.js";
import type { ConnectionSelectionSource } from "../../../state/dialogSources.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../../state/objectPageStore.js";
import { userActionErrorMessage } from "../../../app/state/appErrorState.js";
import { isActiveConnectionSelectionSource } from "../../../state/dialogSourceActiveGuards.js";
import { connectionSelectionSourceFromTab } from "../../../state/dialogSourceFactories.js";
import { isTabActivationTargetInState } from "../../../state/dialogSourceStateGuards.js";
import { createTabWriteQueue, type TabWriteQueue } from "./tabWriteQueue.js";

export type ViewStateApi = Pick<BuckyApi, "updateTab">;

export interface ViewStateActions {
  updateActiveTab(
    patch: Partial<BrowseTabState>,
    options?: { source?: ConnectionSelectionSource; staleStatus?: string },
  ): Promise<boolean>;
  updateViewState(patch: Partial<BrowseTabState>, failureLabel: string): Promise<boolean>;
}

export interface ViewStateActionRunnerOptions {
  api: ViewStateApi;
  applyTabState(state: AppState): void;
  latestActiveTab(): BrowseTabState | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
  tabWriteQueue?: TabWriteQueue;
}

export function createViewStateActions({
  api,
  applyTabState,
  latestActiveTab,
  setObjectPage,
  tabWriteQueue = createTabWriteQueue(),
}: ViewStateActionRunnerOptions): ViewStateActions {
  function updateActiveTab(
    patch: Partial<BrowseTabState>,
    options: { source?: ConnectionSelectionSource; staleStatus?: string } = {},
  ): Promise<boolean> {
    return tabWriteQueue.enqueue(async () => {
      const current = latestActiveTab();
      if (options.source && !isActiveConnectionSelectionSource(current, options.source)) {
        return false;
      }
      const next = { ...(current ?? createDefaultTab()), ...patch };
      const state = await api.updateTab(next);
      if (
        options.source &&
        (!isActiveConnectionSelectionSource(latestActiveTab(), options.source) ||
          !isTabActivationTargetInState(state, next))
      ) {
        setObjectPage((current) => staleViewStateObjectPage(current, options.staleStatus));
        return false;
      }
      applyTabState(state);
      return true;
    });
  }

  async function updateViewState(
    patch: Partial<BrowseTabState>,
    failureLabel: string,
  ): Promise<boolean> {
    const source = connectionSelectionSourceFromTab(latestActiveTab());
    try {
      return await updateActiveTab(patch, source ? { source } : {});
    } catch (error) {
      if (source && !isActiveConnectionSelectionSource(latestActiveTab(), source)) {
        setObjectPage((current) => staleViewStateObjectPage(current));
        return false;
      }
      setObjectPage((current) => failedViewStateObjectPage(current, failureLabel, error));
      return false;
    }
  }

  return { updateActiveTab, updateViewState };
}

export const STALE_VIEW_STATE_STATUS = "View state changed. Repeat the action to continue.";

export function staleViewStateObjectPage(
  current: ObjectPageState,
  status = STALE_VIEW_STATE_STATUS,
): ObjectPageState {
  return {
    ...current,
    loading: false,
    status,
  };
}

export function failedViewStateObjectPage(
  current: ObjectPageState,
  failureLabel: string,
  error: unknown,
): ObjectPageState {
  return {
    ...current,
    status: `${failureLabel}: ${userActionErrorMessage(error)}`,
  };
}
