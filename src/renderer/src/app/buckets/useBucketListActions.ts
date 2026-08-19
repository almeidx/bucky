import type { BuckyApi } from "../../../../preload/api.js";
import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  NormalizedError,
} from "../../../../shared/types.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { BucketListNotice } from "../../state/bucketListStore.js";
import { createBucketListLoadActions } from "./bucketListLoadActionFactory.js";
import {
  type BucketListRequestController,
  type BucketListUpdater,
} from "./bucketListLoadActionTypes.js";
import { bucketStatusBuckets } from "./bucketListState.js";

interface BucketListActionsOptions {
  api: BuckyApi;
  bucketListRequests: BucketListRequestController;
  latestActiveTab(): BrowseTabState | undefined;
  setBucketListNotice(update: BucketListNotice | undefined): void;
  setBuckets(update: BucketListUpdater): void;
}

export interface BucketListActions {
  invalidateBucketListRequest(): void;
  loadBuckets(
    connectionId: ConnectionId,
    options?: { preserveOnError?: boolean; source?: ConnectionDialogSource },
  ): Promise<void>;
  loadBucketsWithVisibleBucket(
    connectionId: ConnectionId,
    bucket: string,
    status?: BucketSummary["status"],
    options?: { showErrorNotice?: boolean; source?: ConnectionDialogSource },
  ): Promise<void>;
  updateVisibleBucketStatus(
    bucketName: string,
    status: BucketSummary["status"],
    error?: NormalizedError,
  ): void;
}

export function useBucketListActions({
  api,
  bucketListRequests,
  latestActiveTab,
  setBucketListNotice,
  setBuckets,
}: BucketListActionsOptions): BucketListActions {
  const { invalidateBucketListRequest, loadBuckets, loadBucketsWithVisibleBucket } =
    createBucketListLoadActions({
      api,
      bucketListRequests,
      latestActiveTab,
      setBucketListNotice,
      setBuckets,
    });

  function updateVisibleBucketStatus(
    bucketName: string,
    status: BucketSummary["status"],
    error?: NormalizedError,
  ): void {
    setBuckets((current) => bucketStatusBuckets(current, bucketName, status, error));
  }

  return {
    invalidateBucketListRequest,
    loadBuckets,
    loadBucketsWithVisibleBucket,
    updateVisibleBucketStatus,
  };
}
