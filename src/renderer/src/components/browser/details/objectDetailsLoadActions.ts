import type {
  BrowseTabState,
  BucketSummary,
  HeadObjectDetails,
  NormalizedError,
} from "../../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../../../state/objectPageStore.js";
import type {
  ObjectDetailsRequestState,
  RequestUpdater,
} from "../../../state/requestLifecycleStore.js";
import type { LoadObjectDetailsForLocation } from "./objectDetailsTypes.js";
import {
  runObjectDetailsLoad,
  type ObjectDetailsLoadApi,
  type ObjectDetailsLoadRequests,
} from "./objectDetailsLoadRunner.js";

export type { ObjectDetailsLoadRequests } from "./objectDetailsLoadRunner.js";

interface ObjectDetailsLoadActionsOptions {
  api: ObjectDetailsLoadApi;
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

export interface ObjectDetailsLoadActions {
  loadObjectDetailsForLocation: LoadObjectDetailsForLocation;
}

export function createObjectDetailsLoadActions({
  api,
  latestActiveTab,
  objectDetailsRequests,
  setInspector,
  setObjectDetailsRequest,
  setObjectPage,
  updateVisibleBucketStatus,
}: ObjectDetailsLoadActionsOptions): ObjectDetailsLoadActions {
  const loadObjectDetailsForLocation: LoadObjectDetailsForLocation = async (
    connectionId,
    bucket,
    key,
    includeTags = false,
    expectedSource,
  ) => {
    return runObjectDetailsLoad({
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
    });
  };

  return { loadObjectDetailsForLocation };
}
