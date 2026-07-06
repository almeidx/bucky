import type { BuckyApi } from "../../../../../preload/api.js";
import type { AppState, BrowseTabState, RendererSnapshot } from "../../../../../shared/types.js";
import {
  dialogSourceFromTab,
  isActiveDialogSource,
  isActiveDialogSourceInState,
} from "../../../utils/appHelpers.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import type { ObjectPageUpdater } from "../../../state/objectPageStore.js";
import {
  failedPrefixNavigationObjectPage,
  stalePrefixNavigationObjectPage,
} from "./browserNavigationObjectPageState.js";

export { STALE_PREFIX_NAVIGATION_STATUS } from "./browserNavigationObjectPageState.js";

interface BrowserNavigationStateActionsOptions {
  api: Pick<BuckyApi, "updateTab">;
  applySnapshot(next: RendererSnapshot): void;
  latestActiveTab(): BrowseTabState | undefined;
  latestSnapshot(): RendererSnapshot | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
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
}: BrowserNavigationStateActionsOptions): BrowserNavigationStateActions {
  async function updateNavigationState(
    source: DialogSource,
    target: BrowseTabState,
    failureLabel: string,
  ): Promise<boolean> {
    const targetSource = dialogSourceFromTab(target);
    if (!targetSource) {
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
    const currentSnapshot = latestSnapshot();
    if (currentSnapshot) {
      applySnapshot({ ...currentSnapshot, state });
    }
    return true;
  }

  function showStalePrefixNavigationStatus(): void {
    setObjectPage((current) => stalePrefixNavigationObjectPage(current));
  }

  return { updateNavigationState };
}
