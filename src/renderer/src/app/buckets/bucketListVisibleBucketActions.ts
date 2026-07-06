import {
  bucketListWithVisibleBucket,
  visibleBucketDiscoveryFailedNotice,
} from "./bucketListState.js";
import type {
  BucketListLoadActions,
  BucketListLoadActionsOptions,
  VisibleBucketListLoadOptions,
} from "./bucketListLoadActionTypes.js";
import { beginBucketListLoad, isCurrentBucketListLoad } from "./bucketListLoadGuards.js";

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
      const nextBuckets = bucketListWithVisibleBucket(
        await api.listBuckets(connectionId),
        bucket,
        status,
      );
      if (!isCurrentBucketListLoad(options, requestId, loadOptions.source)) {
        return;
      }
      setBuckets(nextBuckets);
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
