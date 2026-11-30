import type { HeadObjectDetails } from "../../../../shared/types.js";
import { copyInspectorRawKey, copyInspectorS3Uri, copySelection } from "../../app/clipboard.js";
import { dialogSourceFromTab } from "../../state/dialogSources.js";
import { getInspectorDetails } from "../../state/objectDetailsStore.js";
import { getActiveObjectSelection } from "../../state/objectSelectionStoreSelectors.js";
import { getObjectDetailsRequest } from "../../state/requestLifecycleStore.js";
import { calculateFolderSize } from "../object-actions/folder-size/folderSize.js";
import { openMetadataDialog, openPresignDialog, openTagsDialog } from "../object-details/objectDetails.js";
import { previewObject } from "../preview/objectPreview.js";
import { buildInspectorSelectionModel } from "./inspectorSelectionModel.js";

// The inspector's buttons act on the object it is showing. Which object that is
// is a question about now, so it is read when an action fires rather than
// captured at render; an action on details that are absent, stale or being
// refreshed does nothing.

export function calculateSelectedFolderSize(): void {
	const { activeTab, selectedRows } = getActiveObjectSelection();
	const source = dialogSourceFromTab(activeTab);
	if (source) {
		void calculateFolderSize(selectedRows, source);
	}
}

export function copyShownObjectKey(): void {
	if (shownInspectorDetails()) {
		void copyInspectorRawKey();
	}
}

export function copyShownObjectPublicUrl(): void {
	const details = shownInspectorDetails();
	const { activeTab, selectedRows } = getActiveObjectSelection();
	if (
		details &&
		activeTab?.bucket === details.bucket &&
		selectedRows.length === 1 &&
		selectedRows[0]?.key === details.key
	) {
		void copySelection("public-url");
	}
}

export function copyShownObjectS3Uri(): void {
	if (shownInspectorDetails()) {
		void copyInspectorS3Uri();
	}
}

export function openShownObjectMetadataDialog(): void {
	const details = shownInspectorDetails();
	if (details) {
		void openMetadataDialog(details.key);
	}
}

export function openShownObjectPresignDialog(): void {
	const details = shownInspectorDetails();
	if (details) {
		void openPresignDialog(details.key);
	}
}

export function openShownObjectTagsDialog(): void {
	const details = shownInspectorDetails();
	if (details) {
		void openTagsDialog(details.key);
	}
}

export function previewShownObject(): void {
	const details = shownInspectorDetails();
	if (details) {
		void previewObject(details.key);
	}
}

function shownInspectorDetails(): HeadObjectDetails | undefined {
	const { activeTab, selectedRows } = getActiveObjectSelection();
	const model = buildInspectorSelectionModel({
		bucket: activeTab?.bucket,
		connectionId: activeTab?.connectionId,
		details: getInspectorDetails(),
		request: getObjectDetailsRequest(),
		selectedRows,
	});
	return model.kind === "details" ? model.details : undefined;
}
