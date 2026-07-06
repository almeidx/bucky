import type { BuckyApi } from "../../../../../preload/api.js";
import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  RendererSnapshot,
} from "../../../../../shared/types.js";
import type { ConnectionDialogSource, DialogSource } from "../../../state/dialogSources.js";
import type { ObjectPageUpdater } from "../../../state/objectPageStore.js";
import {
  createBrowserNavigationActions,
  type BrowserNavigationActions,
} from "./browserNavigationActions.js";
import { createBrowserNavigationStateActions } from "./browserNavigationState.js";

interface UseBrowserNavigationActionsOptions {
  activeTab?: BrowseTabState;
  api: Pick<BuckyApi, "updateTab">;
  applySnapshot(next: RendererSnapshot): void;
  cleanupActions: {
    clearBrowserSelection(): void;
  };
  latestActiveTab(): BrowseTabState | undefined;
  latestSnapshot(): RendererSnapshot | undefined;
  loadBucketsWithVisibleBucket(
    connectionId: ConnectionId,
    bucket: string,
    status?: BucketSummary["status"],
    options?: { showErrorNotice?: boolean; source?: ConnectionDialogSource },
  ): Promise<void>;
  loadInspector(key: string, includeTags?: boolean): Promise<void>;
  refreshPrefix(
    tab: BrowseTabState,
    options?: { source?: DialogSource; staleStatus?: string },
  ): Promise<void>;
  setObjectPage(update: ObjectPageUpdater): void;
}

export type { BrowserNavigationActions };

export function useBrowserNavigationActions({
  activeTab,
  api,
  applySnapshot,
  cleanupActions,
  latestActiveTab,
  latestSnapshot,
  loadBucketsWithVisibleBucket,
  loadInspector,
  refreshPrefix,
  setObjectPage,
}: UseBrowserNavigationActionsOptions): BrowserNavigationActions {
  const navigationStateActions = createBrowserNavigationStateActions({
    api,
    applySnapshot,
    latestActiveTab,
    latestSnapshot,
    setObjectPage,
  });
  return createBrowserNavigationActions({
    activeTab,
    cleanupActions,
    loadBucketsWithVisibleBucket,
    loadInspector,
    navigationStateActions,
    refreshPrefix,
  });
}
