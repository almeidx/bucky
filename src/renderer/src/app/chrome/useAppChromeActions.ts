import type { LayoutActions } from "../../components/chrome/useLayoutActions.js";
import {
	setDiagnosticsOpen,
	setInspectorOpen,
	toggleInspector,
	toggleTransferDrawer,
} from "../../components/chrome/workspaceLayout.js";
import { setVerboseLogging } from "../../components/diagnostics/verboseLogging.js";
import {
	confirmRowSoftCeiling,
	isRowSoftCeilingReached,
	openRowSoftCeilingDialog,
} from "../../components/dialogs/rowSoftCeiling.js";
import {
	invalidateBucketListLoad,
	loadBuckets,
	loadBucketsWithVisibleBucket,
	updateVisibleBucketStatus,
} from "../buckets/bucketList.js";
import { promptForRegionAdoption } from "../region-adoption/regionAdoptionPromptState.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface AppChromeActions {
	bucketActions: {
		invalidateBucketListRequest: typeof invalidateBucketListLoad;
		loadBuckets: typeof loadBuckets;
		loadBucketsWithVisibleBucket: typeof loadBucketsWithVisibleBucket;
		updateVisibleBucketStatus: typeof updateVisibleBucketStatus;
	};
	diagnosticsActions: {
		setVerboseLogging: typeof setVerboseLogging;
	};
	layoutActions: LayoutActions;
	regionPromptActions: {
		promptForRegionAdoption: typeof promptForRegionAdoption;
	};
	rowSoftCeilingActions: {
		confirmRowSoftCeiling: typeof confirmRowSoftCeiling;
		isRowSoftCeilingReached: typeof isRowSoftCeilingReached;
		openRowSoftCeilingDialog: typeof openRowSoftCeilingDialog;
	};
}

const appChromeActions: AppChromeActions = {
	bucketActions: {
		invalidateBucketListRequest: invalidateBucketListLoad,
		loadBuckets,
		loadBucketsWithVisibleBucket,
		updateVisibleBucketStatus,
	},
	diagnosticsActions: { setVerboseLogging },
	layoutActions: { setDiagnosticsOpen, setInspectorOpen, toggleInspector, toggleTransferDrawer },
	regionPromptActions: { promptForRegionAdoption },
	rowSoftCeilingActions: { confirmRowSoftCeiling, isRowSoftCeilingReached, openRowSoftCeilingDialog },
};

// TRANSITIONAL(untangle): remove with app/controller
export function useAppChromeActions(_options?: unknown): AppChromeActions {
	return appChromeActions;
}
