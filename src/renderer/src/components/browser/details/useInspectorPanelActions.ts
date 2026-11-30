import { copyBucketName, copyInspectorField, copySelection } from "../../../commands/clipboard.js";
import { openRenameDialog } from "../../dialogs/objectRename.js";
import { requestDownload } from "../../transfers/downloadActions.js";
import { requestDelete } from "../object-actions/delete/objectDelete.js";
import {
	calculateSelectedFolderSize,
	copyShownObjectKey,
	copyShownObjectPublicUrl,
	copyShownObjectS3Uri,
	openShownObjectMetadataDialog,
	openShownObjectPresignDialog,
	openShownObjectTagsDialog,
	previewShownObject,
} from "./inspectorActions.js";
import { loadInspector } from "./objectDetails.js";

// TRANSITIONAL(untangle): remove with app/controller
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

const inspectorPanelActions: InspectorPanelActions = {
	onCalculateSize: calculateSelectedFolderSize,
	onCopyBucket: () => void copyBucketName(),
	onCopyField: (label, value) => void copyInspectorField(label, value),
	onCopyKeys: () => void copySelection("key"),
	onCopyRawKey: copyShownObjectKey,
	onCopyPublicUrl: copyShownObjectPublicUrl,
	onCopyS3Uri: copyShownObjectS3Uri,
	onCopyUris: () => void copySelection("uri"),
	onDelete: () => void requestDelete(),
	onDownload: () => void requestDownload(),
	onMetadata: openShownObjectMetadataDialog,
	onPresign: openShownObjectPresignDialog,
	onPreview: previewShownObject,
	onRename: () => openRenameDialog(),
	onRetryDetails: (key) => void loadInspector(key),
	onTags: openShownObjectTagsDialog,
};

// TRANSITIONAL(untangle): remove with app/controller
export function useInspectorPanelActions(_options?: unknown): InspectorPanelActions {
	return inspectorPanelActions;
}
