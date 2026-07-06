import { createLoadBucketsAction } from "./bucketListDiscoveryActions.js";
import type {
  BucketListLoadActions,
  BucketListLoadActionsOptions,
} from "./bucketListLoadActionTypes.js";
import { createLoadBucketsWithVisibleBucketAction } from "./bucketListVisibleBucketActions.js";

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
