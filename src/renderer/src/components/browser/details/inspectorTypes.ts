export interface InspectorActions {
	onCalculateSize: () => void;
	onPreview: () => void;
	onDownload: () => void;
	onDelete: () => void;
	onRename: () => void;
	onTags: () => void;
	onMetadata: () => void;
	onPresign: () => void;
	onCopyBucket: () => void;
	onCopyField: (label: string, value: string) => void;
	onCopyRawKey: () => void;
	onCopyPublicUrl: () => void;
	onCopyS3Uri: () => void;
	onCopyKeys: () => void;
	onCopyUris: () => void;
}
