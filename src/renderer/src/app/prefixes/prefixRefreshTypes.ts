import type { BuckyApi } from "../../../../preload/api.js";
import type {
  AppState,
  BrowseTabState,
  BucketSummary,
  NormalizedError,
} from "../../../../shared/types.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { OptionalOpeningBucketUpdater } from "../../state/appUiStore.js";
import type { RegionRetryOptions } from "./prefixPageListTypes.js";
import type { PrefixPageListStatusActions } from "./prefixPageListStatus.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";

export interface PrefixRefreshPageListRequests {
  beginPageListRequest(kind: PageListCancelState["kind"]): PageListCancelState;
  finishPageListRequest(cancelState: PageListCancelState): void;
  isCurrentPageListRequest(cancelState: PageListCancelState): boolean;
}

export interface PrefixRefreshActionsOptions {
  api: Pick<BuckyApi, "listPrefix" | "updateTab">;
  applyTabState(state: AppState): void;
  directJumpRequests: {
    invalidateDirectJumpRequest(): void;
  };
  isRowSoftCeilingReached(loadedCount: number, isTruncated: boolean): boolean;
  openRowSoftCeilingDialog(loadedCount: number): void;
  pageListRequests: PrefixRefreshPageListRequests;
  promptForRegionAdoption(
    error: unknown,
    retryTab: BrowseTabState,
    options?: { regionAdoptionAttempted?: boolean },
  ): boolean;
  setCanceledPageList: PrefixPageListStatusActions["setCanceledPageList"];
  setObjectPage(update: ObjectPageUpdater): void;
  setOpeningBucket(update: OptionalOpeningBucketUpdater): void;
  showStalePrefixRefreshStatus: PrefixPageListStatusActions["showStalePrefixRefreshStatus"];
  updateVisibleBucketStatus(
    bucketName: string,
    status: BucketSummary["status"],
    error?: NormalizedError,
  ): void;
}

export interface PrefixRefreshActions {
  refreshPrefix(tab: BrowseTabState, options?: RegionRetryOptions): Promise<void>;
}

export type PrefixRefreshTab = BrowseTabState & {
  bucket: NonNullable<BrowseTabState["bucket"]>;
  connectionId: NonNullable<BrowseTabState["connectionId"]>;
};
