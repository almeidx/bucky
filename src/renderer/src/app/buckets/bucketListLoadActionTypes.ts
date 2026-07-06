import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, BucketSummary, ConnectionId } from "../../../../shared/types.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { BucketListNotice } from "../../state/bucketListStore.js";

export type BucketListUpdater = BucketSummary[] | ((current: BucketSummary[]) => BucketSummary[]);

export interface BucketListRequestController {
  beginBucketListRequest(): number;
  invalidateBucketListRequest(): void;
  isCurrentBucketListRequest(requestId: number): boolean;
}

export interface BucketListLoadOptions {
  preserveOnError?: boolean;
  source?: ConnectionDialogSource;
}

export interface VisibleBucketListLoadOptions {
  showErrorNotice?: boolean;
  source?: ConnectionDialogSource;
}

export interface BucketListLoadActionsOptions {
  api: Pick<BuckyApi, "listBuckets">;
  bucketListRequests: BucketListRequestController;
  latestActiveTab(): BrowseTabState | undefined;
  setBucketListNotice(update: BucketListNotice | undefined): void;
  setBuckets(update: BucketListUpdater): void;
}

export interface BucketListLoadActions {
  invalidateBucketListRequest(): void;
  loadBuckets(connectionId: ConnectionId, options?: BucketListLoadOptions): Promise<void>;
  loadBucketsWithVisibleBucket(
    connectionId: ConnectionId,
    bucket: string,
    status?: BucketSummary["status"],
    options?: VisibleBucketListLoadOptions,
  ): Promise<void>;
}
