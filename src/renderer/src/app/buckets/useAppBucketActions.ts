import { confirmDeleteBucket, requestDeleteBucket } from "./bucketDelete.js";

interface AppBucketActionsOptions {
	browserRequests: {
		cleanup: {
			clearInspectorDetails: () => void;
		};
	};
}

// TRANSITIONAL(untangle): remove with app/controller
export interface AppBucketActions {
	deleteActions: {
		confirmDeleteBucket: () => Promise<void>;
		requestDeleteBucket: typeof requestDeleteBucket;
	};
}

// TRANSITIONAL(untangle): remove with app/controller
export function useAppBucketActions({ browserRequests }: AppBucketActionsOptions): AppBucketActions {
	return {
		deleteActions: {
			confirmDeleteBucket: () => confirmDeleteBucket(browserRequests.cleanup.clearInspectorDetails),
			requestDeleteBucket,
		},
	};
}
