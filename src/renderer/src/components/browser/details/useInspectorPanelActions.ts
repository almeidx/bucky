import type { HeadObjectDetails, ObjectRow } from "../../../../../shared/types.js";
import { dialogSourceFromTab } from "../../../state/dialogSourceFactories.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import { getActiveObjectSelection } from "../../../state/objectSelectionStoreSelectors.js";

export interface InspectorPanelActionsOptions {
	inspector: () => HeadObjectDetails | undefined;
	calculateFolderSize: (rows: readonly ObjectRow[], source?: DialogSource) => void | Promise<void>;
	copyBucketName: () => void | Promise<void>;
	copyInspectorField: (label: string, value: string) => void | Promise<void>;
	copyInspectorRawKey: () => void | Promise<void>;
	copyInspectorS3Uri: () => void | Promise<void>;
	copySelection: (kind: "key" | "uri" | "public-url") => void | Promise<void>;
	loadInspector: (key: string) => void | Promise<void>;
	openMetadataDialog: (key: string) => void | Promise<void>;
	openPresignDialog: (key: string) => void | Promise<void>;
	openRenameDialog: () => void;
	openTagsDialog: (key: string) => void | Promise<void>;
	previewObject: (key: string) => void | Promise<void>;
	requestDelete: () => void | Promise<void>;
	requestDownload: () => void | Promise<void>;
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

// TRANSITIONAL(untangle): remove with app/controller. Every option is still
// handed in: clipboard, object operations and downloads are not module
// functions yet, and the object details actions arrive bound to their own
// injected dependencies.
export function useInspectorPanelActions({
	inspector,
	calculateFolderSize,
	copyBucketName,
	copyInspectorField,
	copyInspectorRawKey,
	copyInspectorS3Uri,
	copySelection,
	loadInspector,
	openMetadataDialog,
	openPresignDialog,
	openRenameDialog,
	openTagsDialog,
	previewObject,
	requestDelete,
	requestDownload,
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
			if (inspector()) {
				void copyInspectorRawKey();
			}
		},
		onCopyPublicUrl: () => {
			const details = inspector();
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
			if (inspector()) {
				void copyInspectorS3Uri();
			}
		},
		onCopyUris: () => void copySelection("uri"),
		onDelete: () => void requestDelete(),
		onDownload: () => void requestDownload(),
		onMetadata: () => {
			const details = inspector();
			if (details) {
				void openMetadataDialog(details.key);
			}
		},
		onPresign: () => {
			const details = inspector();
			if (details) {
				void openPresignDialog(details.key);
			}
		},
		onPreview: () => {
			const details = inspector();
			if (details) {
				void previewObject(details.key);
			}
		},
		onRename: () => openRenameDialog(),
		onRetryDetails: (key) => void loadInspector(key),
		onTags: () => {
			const details = inspector();
			if (details) {
				void openTagsDialog(details.key);
			}
		},
	};
}
