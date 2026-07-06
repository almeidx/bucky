import type { BuckyApi } from "../../../../../preload/api.js";
import type {
  BrowseTabState,
  BucketSummary,
  HeadObjectDetails,
  NormalizedError,
} from "../../../../../shared/types.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import type { ObjectDetailsUpdater } from "../../../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../../../state/objectPageStore.js";
import type { LoadObjectDetailsForLocation } from "./objectDetailsTypes.js";
import {
  isObjectDetailsLoadSourceActive,
  objectDetailsLoadErrorBucketStatus,
  objectDetailsLoadFailedObjectPage,
} from "./objectDetailsLoadState.js";

export type ObjectDetailsLoadApi = Pick<BuckyApi, "headObject">;

export interface ObjectDetailsLoadRequests {
  beginObjectDetailsLoad(): number;
  isCurrentObjectDetailsLoad(requestId: number): boolean;
}

export interface RunObjectDetailsLoadOptions {
  api: ObjectDetailsLoadApi;
  bucket: string;
  connectionId: Parameters<LoadObjectDetailsForLocation>[0];
  expectedSource?: DialogSource;
  includeTags: boolean;
  key: string;
  latestActiveTab(): BrowseTabState | undefined;
  objectDetailsRequests: ObjectDetailsLoadRequests;
  setInspector(update: ObjectDetailsUpdater<HeadObjectDetails>): void;
  setObjectPage(update: ObjectPageUpdater): void;
  updateVisibleBucketStatus(
    bucketName: string,
    status: BucketSummary["status"],
    error?: NormalizedError,
  ): void;
}

export async function runObjectDetailsLoad({
  api,
  bucket,
  connectionId,
  expectedSource,
  includeTags,
  key,
  latestActiveTab,
  objectDetailsRequests,
  setInspector,
  setObjectPage,
  updateVisibleBucketStatus,
}: RunObjectDetailsLoadOptions): Promise<HeadObjectDetails | undefined> {
  const requestId = objectDetailsRequests.beginObjectDetailsLoad();
  const isCurrentLoadForSource = () =>
    objectDetailsRequests.isCurrentObjectDetailsLoad(requestId) &&
    isObjectDetailsLoadSourceActive(latestActiveTab(), expectedSource);

  try {
    const details = await api.headObject(connectionId, bucket, key, includeTags);
    if (!isCurrentLoadForSource()) {
      return undefined;
    }
    setInspector(details);
    updateVisibleBucketStatus(bucket, "verified");
    return details;
  } catch (error) {
    if (isCurrentLoadForSource()) {
      const bucketStatus = objectDetailsLoadErrorBucketStatus(error);
      if (bucketStatus) {
        updateVisibleBucketStatus(bucket, bucketStatus.status, bucketStatus.error);
      }
      setObjectPage((current) => objectDetailsLoadFailedObjectPage(current, error));
    }
    return undefined;
  }
}
