import type { BuckyApi } from "../../../../../preload/api.js";
import { createDefaultTab } from "../../../../../shared/model.js";
import type { AppState, BrowseTabState } from "../../../../../shared/types.js";
import {
  connectionSelectionSourceFromTab,
  isActiveConnectionSelectionSource,
  isTabActivationTargetInState,
} from "../../../utils/appHelpers.js";
import type { ConnectionSelectionSource } from "../../../state/dialogSources.js";
import type { ObjectPageUpdater } from "../../../state/objectPageStore.js";
import { failedViewStateObjectPage, staleViewStateObjectPage } from "./viewStateObjectPageState.js";

export { STALE_VIEW_STATE_STATUS } from "./viewStateObjectPageState.js";

export type ViewStateApi = Pick<BuckyApi, "updateTab">;

export interface ViewStateActions {
  updateActiveTab(
    patch: Partial<BrowseTabState>,
    options?: { source?: ConnectionSelectionSource; staleStatus?: string },
  ): Promise<boolean>;
  updateViewState(patch: Partial<BrowseTabState>, failureLabel: string): Promise<boolean>;
}

export interface ViewStateActionRunnerOptions {
  activeTab?: BrowseTabState;
  api: ViewStateApi;
  applyTabState(state: AppState): void;
  latestActiveTab(): BrowseTabState | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createViewStateActions({
  activeTab,
  api,
  applyTabState,
  latestActiveTab,
  setObjectPage,
}: ViewStateActionRunnerOptions): ViewStateActions {
  async function updateActiveTab(
    patch: Partial<BrowseTabState>,
    options: { source?: ConnectionSelectionSource; staleStatus?: string } = {},
  ): Promise<boolean> {
    const current = activeTab ?? createDefaultTab();
    const next = { ...current, ...patch };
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
  }

  async function updateViewState(
    patch: Partial<BrowseTabState>,
    failureLabel: string,
  ): Promise<boolean> {
    const source = connectionSelectionSourceFromTab(activeTab);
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
