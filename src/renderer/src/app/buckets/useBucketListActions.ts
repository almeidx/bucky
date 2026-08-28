import type { BuckyApi } from "../../../../preload/api.js";
import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  NormalizedError,
} from "../../../../shared/types.js";
import type { BucketListNotice } from "../../state/bucketListStore.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import { isActiveConnectionDialogSource } from "../../state/dialogSourceActiveGuards.js";
import {
  bucketDiscoveryFailedNotice,
  bucketDiscoveryFailureBuckets,
  bucketListWithVisibleBucket,
  bucketStatusBuckets,
  loadingBucketListNotice,
  retainDiscoveredBucketHealth,
  visibleBucketDiscoveryFailedNotice,
} from "./bucketListState.js";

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

export function createBucketListLoadActions(
  options: BucketListLoadActionsOptions,
): BucketListLoadActions {
  function invalidateBucketListRequest(): void {
    options.bucketListRequests.invalidateBucketListRequest();
    options.setBucketListNotice(undefined);
  }

  return {
    invalidateBucketListRequest,
    loadBuckets: createLoadBucketsAction(options),
    loadBucketsWithVisibleBucket: createLoadBucketsWithVisibleBucketAction(options),
  };
}

export function createLoadBucketsAction(
  options: BucketListLoadActionsOptions,
): BucketListLoadActions["loadBuckets"] {
  const { api, setBucketListNotice, setBuckets } = options;

  return async function loadBuckets(
    connectionId,
    loadOptions: BucketListLoadOptions = {},
  ): Promise<void> {
    const requestId = beginBucketListLoad(options, loadOptions.preserveOnError);
    try {
      const nextBuckets = await api.listBuckets(connectionId);
      if (!isCurrentBucketListLoad(options, requestId, loadOptions.source)) {
        return;
      }
      setBuckets((current) => retainDiscoveredBucketHealth(nextBuckets, current));
      setBucketListNotice(undefined);
    } catch (error) {
      if (!isCurrentBucketListLoad(options, requestId, loadOptions.source)) {
        return;
      }
      setBuckets((current) => bucketDiscoveryFailureBuckets(current, loadOptions.preserveOnError));
      setBucketListNotice(bucketDiscoveryFailedNotice(error, loadOptions.preserveOnError));
    }
  };
}

export function createLoadBucketsWithVisibleBucketAction(
  options: BucketListLoadActionsOptions,
): BucketListLoadActions["loadBucketsWithVisibleBucket"] {
  const { api, setBucketListNotice, setBuckets } = options;

  return async function loadBucketsWithVisibleBucket(
    connectionId,
    bucket,
    status = "verified",
    loadOptions: VisibleBucketListLoadOptions = {},
  ): Promise<void> {
    const requestId = beginBucketListLoad(options);
    try {
      const discovered = await api.listBuckets(connectionId);
      if (!isCurrentBucketListLoad(options, requestId, loadOptions.source)) {
        return;
      }
      setBuckets((current) => {
        const retained = retainDiscoveredBucketHealth(discovered, current);
        const currentStatus = current.find((candidate) => candidate.name === bucket)?.status;
        const visibleStatus =
          currentStatus === "verified" || currentStatus === "error" ? currentStatus : status;
        return bucketListWithVisibleBucket(retained, bucket, visibleStatus);
      });
      setBucketListNotice(undefined);
    } catch (error) {
      if (!isCurrentBucketListLoad(options, requestId, loadOptions.source)) {
        return;
      }
      setBuckets((current) => bucketListWithVisibleBucket(current, bucket, status));
      setBucketListNotice(visibleBucketDiscoveryFailedNotice(error, loadOptions.showErrorNotice));
    }
  };
}

type BucketListLoadGuardOptions = Pick<
  BucketListLoadActionsOptions,
  "bucketListRequests" | "latestActiveTab" | "setBucketListNotice"
>;

export function beginBucketListLoad(
  {
    bucketListRequests,
    setBucketListNotice,
  }: Pick<BucketListLoadGuardOptions, "bucketListRequests" | "setBucketListNotice">,
  refreshing = false,
): number {
  const requestId = bucketListRequests.beginBucketListRequest();
  setBucketListNotice(loadingBucketListNotice(refreshing));
  return requestId;
}

export function isCurrentBucketListLoad(
  { bucketListRequests, latestActiveTab, setBucketListNotice }: BucketListLoadGuardOptions,
  requestId: number,
  source: ConnectionDialogSource | undefined,
): boolean {
  if (!bucketListRequests.isCurrentBucketListRequest(requestId)) {
    return false;
  }
  if (source && !isActiveConnectionDialogSource(latestActiveTab(), source)) {
    setBucketListNotice(undefined);
    return false;
  }
  return true;
}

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
