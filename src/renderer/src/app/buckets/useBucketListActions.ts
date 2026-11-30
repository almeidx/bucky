import {
	invalidateBucketListLoad,
	loadBuckets,
	loadBucketsWithVisibleBucket,
	updateVisibleBucketStatus,
} from "./bucketList.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface BucketListActions {
	invalidateBucketListRequest: typeof invalidateBucketListLoad;
	loadBuckets: typeof loadBuckets;
	loadBucketsWithVisibleBucket: typeof loadBucketsWithVisibleBucket;
	updateVisibleBucketStatus: typeof updateVisibleBucketStatus;
}

const bucketListActions: BucketListActions = {
	invalidateBucketListRequest: invalidateBucketListLoad,
	loadBuckets,
	loadBucketsWithVisibleBucket,
	updateVisibleBucketStatus,
};

// TRANSITIONAL(untangle): remove with app/controller
export function useBucketListActions(_options?: unknown): BucketListActions {
	return bucketListActions;
}
