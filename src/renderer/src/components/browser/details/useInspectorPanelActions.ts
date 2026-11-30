import type { HeadObjectDetails, ObjectRow } from "../../../../../shared/types.js";
import {
	copyBucketName,
	copyInspectorField,
	copyInspectorRawKey,
	copyInspectorS3Uri,
	copySelection,
} from "../../../commands/clipboard.js";
import { dialogSourceFromTab } from "../../../state/dialogSourceFactories.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import { getInspectorDetails } from "../../../state/objectDetailsStore.js";
import { getActiveObjectSelection } from "../../../state/objectSelectionStoreSelectors.js";
import { getObjectDetailsRequest } from "../../../state/requestLifecycleStore.js";
import { requestDownload } from "../../transfers/downloadActions.js";
import { previewObject } from "../preview/objectPreview.js";
import { matchingInspectorDetails } from "./inspectorSelectionModel.js";
import { loadInspector, openMetadataDialog, openPresignDialog, openTagsDialog } from "./objectDetails.js";

/** What the inspector panel still receives from object operations, which are not module functions yet. */
export interface InspectorPanelActionsOptions {
	calculateFolderSize: (rows: readonly ObjectRow[], source?: DialogSource) => void | Promise<void>;
	openRenameDialog: () => void;
	requestDelete: () => void | Promise<void>;
}

export interface InspectorPanelActions {
	onCalculateSize: () => void;
	onCopyBucket: () => void;
	onCopyField: (label: string, value: string) => void;
	onCopyKeys: () => void;
	onCopyPublicUrl: () => void;
	onCopyRawKey: () => void;
	onCopyS3Uri: () => void;
	onCopyUris: () => void;
	onDelete: () => void;
	onDownload: () => void;
	onMetadata: () => void;
	onPresign: () => void;
	onPreview: () => void;
	onRename: () => void;
	onRetryDetails: (key: string) => void;
	onTags: () => void;
}

// TRANSITIONAL(untangle): remove with app/controller
export function useInspectorPanelActions({
	calculateFolderSize,
	openRenameDialog,
	requestDelete,
}: InspectorPanelActionsOptions): InspectorPanelActions {
	return {
		onCalculateSize: () => {
			const { activeTab, selectedRows } = getActiveObjectSelection();
			const source = dialogSourceFromTab(activeTab);
			if (source) {
				void calculateFolderSize(selectedRows, source);
			}
		},
		onCopyBucket: () => void copyBucketName(),
		onCopyField: (label, value) => void copyInspectorField(label, value),
		onCopyKeys: () => void copySelection("key"),
		onCopyRawKey: () => {
			if (shownInspectorDetails()) {
				void copyInspectorRawKey();
			}
		},
		onCopyPublicUrl: () => {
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
		},
		onCopyS3Uri: () => {
			if (shownInspectorDetails()) {
				void copyInspectorS3Uri();
			}
		},
		onCopyUris: () => void copySelection("uri"),
		onDelete: () => void requestDelete(),
		onDownload: () => void requestDownload(),
		onMetadata: () => {
			const details = shownInspectorDetails();
			if (details) {
				void openMetadataDialog(details.key);
			}
		},
		onPresign: () => {
			const details = shownInspectorDetails();
			if (details) {
				void openPresignDialog(details.key);
			}
		},
		onPreview: () => {
			const details = shownInspectorDetails();
			if (details) {
				void previewObject(details.key);
			}
		},
		onRename: () => openRenameDialog(),
		onRetryDetails: (key) => void loadInspector(key),
		onTags: () => {
			const details = shownInspectorDetails();
			if (details) {
				void openTagsDialog(details.key);
			}
		},
	};
}

// Which object the inspector is showing is a question about now, so it is read
// when an action fires rather than captured at render.
function shownInspectorDetails(): HeadObjectDetails | undefined {
	const { activeTab, selectedRows } = getActiveObjectSelection();
	return matchingInspectorDetails(activeTab, selectedRows, getInspectorDetails(), getObjectDetailsRequest());
}
