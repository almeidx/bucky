export interface InspectorActions {
  onPreview(): void;
  onDownload(): void;
  onDelete(): void;
  onRename(): void;
  onTags(): void;
  onMetadata(): void;
  onPresign(): void;
  onCopyBucket(): void;
  onCopyRawKey(): void;
  onCopyS3Uri(): void;
  onCopyKeys(): void;
  onCopyUris(): void;
}
