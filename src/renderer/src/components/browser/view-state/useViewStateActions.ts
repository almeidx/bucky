import type { AppState, BrowseTabState } from "../../../../../shared/types.js";
import type { ObjectPageUpdater } from "../../../state/objectPageStore.js";
import {
  createViewStateActions,
  type ViewStateActions as ViewStateActionsContract,
  type ViewStateApi,
} from "./viewStateActionRunner.js";
import type { TabWriteQueue } from "./tabWriteQueue.js";

interface ViewStateActionsOptions {
  api: ViewStateApi;
  applyTabState(state: AppState): void;
  latestActiveTab(): BrowseTabState | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
  tabWriteQueue: TabWriteQueue;
}

export type { ViewStateActions } from "./viewStateActionRunner.js";

export function useViewStateActions({
  api,
  applyTabState,
  latestActiveTab,
  setObjectPage,
  tabWriteQueue,
}: ViewStateActionsOptions): ViewStateActionsContract {
  return createViewStateActions({
    api,
    applyTabState,
    latestActiveTab,
    setObjectPage,
    tabWriteQueue,
  });
}
