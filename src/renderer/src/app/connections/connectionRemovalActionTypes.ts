import type { BuckyApi } from "../../../../preload/api.js";
import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  RendererSnapshot,
} from "../../../../shared/types.js";
import type { ConnectionSelectionSource } from "../../state/dialogSources.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";

export type BucketListUpdater = BucketSummary[] | ((current: BucketSummary[]) => BucketSummary[]);

export type ConnectionRemovalApi = Pick<BuckyApi, "removeConnection">;

export interface ConnectionRemovalActions {
  confirmRemoveConnection(): Promise<void>;
}

export interface ConnectionRemovalActionRunnerOptions {
  activeTab?: BrowseTabState;
  api: ConnectionRemovalApi;
  latestDialog(): DialogState;
  applyConfigSnapshot(next: RendererSnapshot): void;
  applySnapshot(next: RendererSnapshot): void;
  cleanupActions: {
    clearBrowserSelection(): void;
  };
  invalidateBucketListRequest(): void;
  latestActiveTab(): BrowseTabState | undefined;
  latestSnapshot(): RendererSnapshot | undefined;
  selectConnection(connectionId: ConnectionId): Promise<void>;
  setBuckets(update: BucketListUpdater): void;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
  updateActiveTab(
    patch: Partial<BrowseTabState>,
    options?: { source?: ConnectionSelectionSource; staleStatus?: string },
  ): Promise<boolean>;
}
