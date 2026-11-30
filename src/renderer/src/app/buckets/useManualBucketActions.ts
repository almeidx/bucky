import { openManualBucketDialog, saveManualBucket } from "./manualBucket.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface ManualBucketActions {
	openManualBucketDialog: typeof openManualBucketDialog;
	saveManualBucket: typeof saveManualBucket;
}

const manualBucketActions: ManualBucketActions = { openManualBucketDialog, saveManualBucket };

// TRANSITIONAL(untangle): remove with app/controller
export function useManualBucketActions(_options?: unknown): ManualBucketActions {
	return manualBucketActions;
}
