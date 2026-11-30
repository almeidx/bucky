import {
	cancelPreview,
	clearDeletedPreviewState,
	closePreviewOverlay,
	previewObject,
} from "../preview/objectPreview.js";
import {
	loadInspector,
	loadObjectDetailsForLocation,
	type ObjectDetailsDeps,
	openMetadataDialog,
	openPresignDialog,
	openTagsDialog,
} from "./objectDetails.js";

type WithoutDeps<Action> = Action extends (deps: ObjectDetailsDeps, ...args: infer Args) => infer Result
	? (...args: Args) => Result
	: never;

// TRANSITIONAL(untangle): remove with app/controller
export interface ObjectDetailsActions {
	cancelPreview: typeof cancelPreview;
	clearDeletedPreviewState: typeof clearDeletedPreviewState;
	closePreviewOverlay: typeof closePreviewOverlay;
	loadInspector: WithoutDeps<typeof loadInspector>;
	loadObjectDetailsForLocation: WithoutDeps<typeof loadObjectDetailsForLocation>;
	openMetadataDialog: WithoutDeps<typeof openMetadataDialog>;
	openPresignDialog: WithoutDeps<typeof openPresignDialog>;
	openTagsDialog: WithoutDeps<typeof openTagsDialog>;
	previewObject: WithoutDeps<typeof previewObject>;
}

// TRANSITIONAL(untangle): remove with app/controller
export function useObjectDetailsActions({
	objectDetailsRequests,
	updateVisibleBucketStatus,
}: {
	objectDetailsRequests: Pick<ObjectDetailsDeps, "beginObjectDetailsLoad" | "isCurrentObjectDetailsLoad">;
	updateVisibleBucketStatus: ObjectDetailsDeps["updateVisibleBucketStatus"];
}): ObjectDetailsActions {
	const deps: ObjectDetailsDeps = {
		beginObjectDetailsLoad: objectDetailsRequests.beginObjectDetailsLoad,
		isCurrentObjectDetailsLoad: objectDetailsRequests.isCurrentObjectDetailsLoad,
		updateVisibleBucketStatus,
	};

	return {
		cancelPreview,
		clearDeletedPreviewState,
		closePreviewOverlay,
		loadInspector: (...args) => loadInspector(deps, ...args),
		loadObjectDetailsForLocation: (...args) => loadObjectDetailsForLocation(deps, ...args),
		openMetadataDialog: (...args) => openMetadataDialog(deps, ...args),
		openPresignDialog: (...args) => openPresignDialog(deps, ...args),
		openTagsDialog: (...args) => openTagsDialog(deps, ...args),
		previewObject: (...args) => previewObject(deps, ...args),
	};
}
