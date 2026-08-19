import { bucketDiscoveryFailedNotice, bucketDiscoveryFailureBuckets } from "./bucketListState.js";
import type {
  BucketListLoadActions,
  BucketListLoadActionsOptions,
  BucketListLoadOptions,
} from "./bucketListLoadActionTypes.js";
import { beginBucketListLoad, isCurrentBucketListLoad } from "./bucketListLoadGuards.js";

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
      setBuckets(nextBuckets);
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
