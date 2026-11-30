import {
	cancelPreview,
	clearDeletedPreviewState,
	closePreviewOverlay,
	previewObject,
} from "../preview/objectPreview.js";
import {
	loadInspector,
	loadObjectDetailsForLocation,
	openMetadataDialog,
	openPresignDialog,
	openTagsDialog,
} from "./objectDetails.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface ObjectDetailsActions {
	cancelPreview: typeof cancelPreview;
	clearDeletedPreviewState: typeof clearDeletedPreviewState;
	closePreviewOverlay: typeof closePreviewOverlay;
	loadInspector: typeof loadInspector;
	loadObjectDetailsForLocation: typeof loadObjectDetailsForLocation;
	openMetadataDialog: typeof openMetadataDialog;
	openPresignDialog: typeof openPresignDialog;
	openTagsDialog: typeof openTagsDialog;
	previewObject: typeof previewObject;
}

const objectDetailsActions: ObjectDetailsActions = {
	cancelPreview,
	clearDeletedPreviewState,
	closePreviewOverlay,
	loadInspector,
	loadObjectDetailsForLocation,
	openMetadataDialog,
	openPresignDialog,
	openTagsDialog,
	previewObject,
};

// TRANSITIONAL(untangle): remove with app/controller
export function useObjectDetailsActions(_options?: unknown): ObjectDetailsActions {
	return objectDetailsActions;
}
