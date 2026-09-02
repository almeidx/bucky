import type { BuckyApi } from "../../../../../preload/api.js";
import type { AppState, BrowseTabState, RendererSnapshot } from "../../../../../shared/types.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../../state/objectPageStore.js";
import { userActionErrorMessage } from "../../../app/state/appErrorState.js";
import { isActiveDialogSource } from "../../../state/dialogSourceActiveGuards.js";
import { dialogSourceFromTab } from "../../../state/dialogSourceFactories.js";
import { isActiveDialogSourceInState } from "../../../state/dialogSourceStateGuards.js";
import { createTabWriteQueue, type TabWriteQueue } from "../view-state/tabWriteQueue.js";

interface BrowserNavigationStateActionsOptions {
  api: Pick<BuckyApi, "updateTab">;
  applySnapshot(next: RendererSnapshot): void;
  latestActiveTab(): BrowseTabState | undefined;
  latestSnapshot(): RendererSnapshot | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
  tabWriteQueue?: TabWriteQueue;
}

export interface BrowserNavigationStateActions {
  updateNavigationState(
    source: DialogSource,
    target: BrowseTabState,
    failureLabel: string,
  ): Promise<boolean>;
}

export function createBrowserNavigationStateActions({
  api,
  applySnapshot,
  latestActiveTab,
  latestSnapshot,
  setObjectPage,
  tabWriteQueue = createTabWriteQueue(),
}: BrowserNavigationStateActionsOptions): BrowserNavigationStateActions {
  function updateNavigationState(
    source: DialogSource,
    target: BrowseTabState,
    failureLabel: string,
  ): Promise<boolean> {
    const targetSource = dialogSourceFromTab(target);
    if (!targetSource) {
      return Promise.resolve(false);
    }
    return tabWriteQueue.enqueue(async () => {
      if (!isActiveDialogSource(latestActiveTab(), source)) {
        showStalePrefixNavigationStatus();
        return false;
      }
      let state: AppState;
      try {
        state = await api.updateTab(target);
      } catch (error) {
        if (!isActiveDialogSource(latestActiveTab(), source)) {
          showStalePrefixNavigationStatus();
          return false;
        }
        setObjectPage((current) => failedPrefixNavigationObjectPage(current, failureLabel, error));
        return false;
      }
      if (
        !isActiveDialogSource(latestActiveTab(), source) ||
        !isActiveDialogSourceInState(state, targetSource)
      ) {
        showStalePrefixNavigationStatus();
        return false;
      }
      setObjectPage(loadingPrefixNavigationObjectPage);
      const currentSnapshot = latestSnapshot();
      if (currentSnapshot) {
        applySnapshot({ ...currentSnapshot, state });
      }
      return true;
    });
  }

  function showStalePrefixNavigationStatus(): void {
    setObjectPage((current) => stalePrefixNavigationObjectPage(current));
  }

  return { updateNavigationState };
}

function loadingPrefixNavigationObjectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: true,
    status: "Loading prefix.",
    transition: "navigation",
    fullyLoaded: false,
  };
}

export const STALE_PREFIX_NAVIGATION_STATUS =
  "Navigation context changed. Repeat the navigation to continue.";

export function stalePrefixNavigationObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    loading: false,
    status: STALE_PREFIX_NAVIGATION_STATUS,
  };
}

export function failedPrefixNavigationObjectPage(
  current: ObjectPageState,
  failureLabel: string,
  error: unknown,
): ObjectPageState {
  return {
    ...current,
    status: `${failureLabel}: ${userActionErrorMessage(error)}`,
  };
}
