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
import type { TabWriteQueue } from "../view-state/tabWriteQueue.js";

interface UseBrowserNavigationActionsOptions {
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
  tabWriteQueue: TabWriteQueue;
}

export type { BrowserNavigationActions };

export function useBrowserNavigationActions({
  api,
  applySnapshot,
  cleanupActions,
  latestActiveTab,
  latestSnapshot,
  loadBucketsWithVisibleBucket,
  loadInspector,
  refreshPrefix,
  setObjectPage,
  tabWriteQueue,
}: UseBrowserNavigationActionsOptions): BrowserNavigationActions {
  const navigationStateActions = createBrowserNavigationStateActions({
    api,
    applySnapshot,
    latestActiveTab,
    latestSnapshot,
    setObjectPage,
    tabWriteQueue,
  });
  return createBrowserNavigationActions({
    cleanupActions,
    latestActiveTab,
    loadBucketsWithVisibleBucket,
    loadInspector,
    navigationStateActions,
    refreshPrefix,
  });
}
