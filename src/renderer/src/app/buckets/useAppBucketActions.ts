import { confirmDeleteBucket, requestDeleteBucket } from "./bucketDelete.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface AppBucketActions {
	deleteActions: {
		confirmDeleteBucket: typeof confirmDeleteBucket;
		requestDeleteBucket: typeof requestDeleteBucket;
	};
}

const appBucketActions: AppBucketActions = { deleteActions: { confirmDeleteBucket, requestDeleteBucket } };

// TRANSITIONAL(untangle): remove with app/controller
export function useAppBucketActions(_options?: unknown): AppBucketActions {
	return appBucketActions;
}
