import type { BuckyApi } from "../../../../preload/api.js";
import type {
  AppState,
  BrowseTabState,
  BucketSummary,
  NormalizedError,
} from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";
import type { OptionalOpeningBucketUpdater } from "../../state/appUiStore.js";

export interface RegionRetryOptions {
  regionAdoptionAttempted?: boolean;
  restoreSelection?: boolean;
  source?: DialogSource;
  staleStatus?: string;
}

export interface PrefixPageListActionsOptions {
  activeTab?: BrowseTabState;
  api: Pick<BuckyApi, "cancelListPrefixRequest" | "listPrefix" | "updateTab">;
  page: ObjectPageState;
  applyTabState(state: AppState): void;
  directJumpRequests: {
    invalidateDirectJumpRequest(): void;
  };
  isRowSoftCeilingReached(loadedCount: number, isTruncated: boolean): boolean;
  latestActiveTab(): BrowseTabState | undefined;
  openRowSoftCeilingDialog(loadedCount: number): void;
  pageListRequests: {
    beginPageListRequest(kind: PageListCancelState["kind"]): PageListCancelState;
    cancelPageListRequest(): PageListCancelState | undefined;
    finishPageListRequest(cancelState: PageListCancelState): void;
    isCurrentPageListRequest(cancelState: PageListCancelState): boolean;
    isPrefetchContinuationActive(continuationToken: string): boolean;
    setPrefetchContinuation(continuationToken: string | undefined): void;
  };
  promptForRegionAdoption(
    error: unknown,
    retryTab: BrowseTabState,
    options?: { regionAdoptionAttempted?: boolean },
  ): boolean;
  setObjectPage(update: ObjectPageUpdater): void;
  setOpeningBucket(update: OptionalOpeningBucketUpdater): void;
  updateVisibleBucketStatus(
    bucketName: string,
    status: BucketSummary["status"],
    error?: NormalizedError,
  ): void;
}

export interface PrefixPageListActions {
  cancelPageListRequest(): void;
  prefetchNextPage(): Promise<void>;
  refreshPrefix(tab: BrowseTabState, options?: RegionRetryOptions): Promise<void>;
  setCanceledPageList(cancelState: PageListCancelState): void;
  showStalePrefixRefreshStatus(options: RegionRetryOptions): boolean;
}
