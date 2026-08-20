import type { BrowseTabState, RendererSnapshot, TransferItem } from "../../../../shared/types.js";
import { userActionErrorMessage } from "../state/appErrorState.js";
import { connectionDialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type {
  ReportsUpdater,
  StartupPrefixLoader,
  StartupSnapshotActionsOptions,
  StartupSnapshotApi,
} from "./startupSnapshotTypes.js";

interface StartupInitialSnapshotLoaderOptions {
  api: StartupSnapshotApi;
  applySnapshot(next: RendererSnapshot): void;
  beginStartupSnapshotRequest(): number;
  isCurrentStartupSnapshotRequest(requestId: number): boolean;
  loadBuckets: StartupSnapshotActionsOptions["loadBuckets"];
  loadBucketsWithVisibleBucket: StartupSnapshotActionsOptions["loadBucketsWithVisibleBucket"];
  loadStartupPrefix: StartupPrefixLoader["loadStartupPrefix"];
  setObjectPage(update: ObjectPageUpdater): void;
  setReports(update: ReportsUpdater): void;
  setStartupError(update: string | undefined): void;
  setTransfers(update: TransferItem[]): void;
}

export function createStartupInitialSnapshotLoader({
  api,
  applySnapshot,
  beginStartupSnapshotRequest,
  isCurrentStartupSnapshotRequest,
  loadBuckets,
  loadBucketsWithVisibleBucket,
  loadStartupPrefix,
  setObjectPage,
  setReports,
  setStartupError,
  setTransfers,
}: StartupInitialSnapshotLoaderOptions): () => Promise<void> {
  return async function loadInitialSnapshot(): Promise<void> {
    const requestId = beginStartupSnapshotRequest();
    try {
      const next = await api.snapshot();
      if (!isCurrentStartupSnapshotRequest(requestId)) {
        return;
      }
      applySnapshot(next);
      setStartupError(undefined);
      setTransfers(next.transfers);
      setReports((current) => (current.length > 0 ? current : next.state.recentReports));
      const active = activeTabFromSnapshot(next);
      if (active?.connectionId && active.bucket) {
        const startupConnectionSource = connectionDialogSourceFromTab(active);
        void loadBucketsWithVisibleBucket(active.connectionId, active.bucket, "unverified", {
          showErrorNotice: true,
          source: startupConnectionSource,
        });
      } else if (active?.connectionId) {
        void loadBuckets(active.connectionId, { source: connectionDialogSourceFromTab(active) });
      }
      if (active?.connectionId && active.bucket) {
        loadStartupPrefix(active, next);
      }
    } catch (error) {
      if (!isCurrentStartupSnapshotRequest(requestId)) {
        return;
      }
      setStartupError(userActionErrorMessage(error));
      setObjectPage((current) => ({
        ...current,
        loading: false,
        status: "Startup failed.",
      }));
    }
  };
}

function activeTabFromSnapshot(next: RendererSnapshot): BrowseTabState | undefined {
  return next.state.tabs.find((tab) => tab.id === next.state.activeTabId);
}
