import {
	copyBucketName,
	copyInspectorField,
	copyInspectorRawKey,
	copyInspectorS3Uri,
	copySelection,
	copyText,
} from "./clipboard.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface ClipboardActions {
	copyBucketName: typeof copyBucketName;
	copyInspectorField: typeof copyInspectorField;
	copyInspectorRawKey: typeof copyInspectorRawKey;
	copyInspectorS3Uri: typeof copyInspectorS3Uri;
	copySelection: typeof copySelection;
	copyText: typeof copyText;
}

const clipboardActions: ClipboardActions = {
	copyBucketName,
	copyInspectorField,
	copyInspectorRawKey,
	copyInspectorS3Uri,
	copySelection,
	copyText,
};

// TRANSITIONAL(untangle): remove with app/controller
export function useClipboardActions(_options?: unknown): ClipboardActions {
	return clipboardActions;
}
