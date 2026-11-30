import type { HeadObjectDetails } from "../../../../shared/types.js";
import { copySelection, copyText } from "../../app/clipboard.js";
import { dialogSourceFromTab } from "../../state/dialogSources.js";
import { getInspectorDetails } from "../../state/objectDetailsStore.js";
import { getActiveObjectSelection } from "../../state/objectSelectionStoreSelectors.js";
import { getRendererActiveTab } from "../../state/rendererSnapshotStore.js";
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

export function copyBucketName(): void {
	const source = dialogSourceFromTab(getRendererActiveTab());
	if (source) {
		void copyText("Copy bucket name", source.bucket, source);
	}
}

export function copyInspectorField(label: string, value: string): void {
	void copyText(`Copy ${label}`, value, dialogSourceFromTab(getRendererActiveTab()));
}

export function copyShownObjectKey(): void {
	const details = shownInspectorDetails();
	if (details) {
		void copyText("Copy raw key", details.key, dialogSourceFromTab(getRendererActiveTab()));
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
	const details = shownInspectorDetails();
	if (details) {
		void copyText("Copy S3 URI", details.s3Uri, dialogSourceFromTab(getRendererActiveTab()));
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
