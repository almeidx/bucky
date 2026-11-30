import { openManualBucketDialog, saveManualBucket } from "./manualBucket.js";

interface ManualBucketActionsOptions {
	chooseBucket: (bucket: string) => Promise<void>;
}

// TRANSITIONAL(untangle): remove with app/controller
export interface ManualBucketActions {
	openManualBucketDialog: typeof openManualBucketDialog;
	saveManualBucket: (openAfterSave?: boolean) => Promise<void>;
}

// TRANSITIONAL(untangle): remove with app/controller
export function useManualBucketActions({ chooseBucket }: ManualBucketActionsOptions): ManualBucketActions {
	return {
		openManualBucketDialog,
		saveManualBucket: (openAfterSave) => saveManualBucket(chooseBucket, openAfterSave),
	};
}
