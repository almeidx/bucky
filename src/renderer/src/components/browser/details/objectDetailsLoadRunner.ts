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
import type {
  ObjectDetailsRequestState,
  RequestUpdater,
} from "../../../state/requestLifecycleStore.js";
import type { LoadObjectDetailsForLocation } from "./objectDetailsTypes.js";
import {
  isObjectDetailsLoadSourceActive,
  objectDetailsLoadErrorBucketStatus,
  objectDetailsLoadFailureStatus,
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
  setObjectDetailsRequest(update: RequestUpdater<ObjectDetailsRequestState>): void;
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
  setObjectDetailsRequest,
  setObjectPage,
  updateVisibleBucketStatus,
}: RunObjectDetailsLoadOptions): Promise<HeadObjectDetails | undefined> {
  const requestId = objectDetailsRequests.beginObjectDetailsLoad();
  const requestTarget = { bucket, connectionId, key, requestId };
  const clearRequestIfOwned = (current: ObjectDetailsRequestState | undefined) =>
    current?.requestId === requestId ? undefined : current;
  setObjectDetailsRequest({ ...requestTarget, status: "loading" });
  const isCurrentLoadForSource = () =>
    objectDetailsRequests.isCurrentObjectDetailsLoad(requestId) &&
    isObjectDetailsLoadSourceActive(latestActiveTab(), expectedSource);

  try {
    const details = await api.headObject(connectionId, bucket, key, includeTags);
    if (!isCurrentLoadForSource()) {
      setObjectDetailsRequest(clearRequestIfOwned);
      return undefined;
    }
    setInspector(details);
    setObjectDetailsRequest(clearRequestIfOwned);
    updateVisibleBucketStatus(bucket, "verified");
    return details;
  } catch (error) {
    if (isCurrentLoadForSource()) {
      const message = objectDetailsLoadFailureStatus(error);
      const bucketStatus = objectDetailsLoadErrorBucketStatus(error);
      if (bucketStatus) {
        updateVisibleBucketStatus(bucket, bucketStatus.status, bucketStatus.error);
      }
      setObjectDetailsRequest({ ...requestTarget, message, status: "error" });
      setObjectPage((current) => objectDetailsLoadFailedObjectPage(current, error));
    } else {
      setObjectDetailsRequest(clearRequestIfOwned);
    }
    return undefined;
  }
}
