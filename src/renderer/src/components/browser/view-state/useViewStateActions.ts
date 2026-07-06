import type { AppState, BrowseTabState } from "../../../../../shared/types.js";
import type { ObjectPageUpdater } from "../../../state/objectPageStore.js";
import {
  createViewStateActions,
  type ViewStateActions as ViewStateActionsContract,
  type ViewStateApi,
} from "./viewStateActionRunner.js";

interface ViewStateActionsOptions {
  activeTab?: BrowseTabState;
  api: ViewStateApi;
  applyTabState(state: AppState): void;
  latestActiveTab(): BrowseTabState | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
}

export type { ViewStateActions } from "./viewStateActionRunner.js";

export function useViewStateActions({
  activeTab,
  api,
  applyTabState,
  latestActiveTab,
  setObjectPage,
}: ViewStateActionsOptions): ViewStateActionsContract {
  return createViewStateActions({
    activeTab,
    api,
    applyTabState,
    latestActiveTab,
    setObjectPage,
  });
}
