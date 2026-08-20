import type { HeadObjectDetails } from "../../../../../shared/types.js";

export interface InspectorPanelActionsOptions {
  inspector(): HeadObjectDetails | undefined;
  copyBucketName(): void | Promise<void>;
  copyInspectorRawKey(): void | Promise<void>;
  copyInspectorS3Uri(): void | Promise<void>;
  copySelection(kind: "key" | "uri"): void | Promise<void>;
  loadInspector(key: string): void | Promise<void>;
  openMetadataDialog(key: string): void | Promise<void>;
  openPresignDialog(key: string): void | Promise<void>;
  openRenameDialog(): void;
  openTagsDialog(key: string): void | Promise<void>;
  previewObject(key: string): void | Promise<void>;
  requestDelete(): void | Promise<void>;
  requestDownload(): void | Promise<void>;
}

export interface InspectorPanelActions {
  onCopyBucket(): void;
  onCopyKeys(): void;
  onCopyRawKey(): void;
  onCopyS3Uri(): void;
  onCopyUris(): void;
  onDelete(): void;
  onDownload(): void;
  onMetadata(): void;
  onPresign(): void;
  onPreview(): void;
  onRename(): void;
  onRetryDetails(key: string): void;
  onTags(): void;
}

export function useInspectorPanelActions({
  inspector,
  copyBucketName,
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
    onCopyBucket: () => void copyBucketName(),
    onCopyKeys: () => void copySelection("key"),
    onCopyRawKey: () => {
      if (inspector()) {
        void copyInspectorRawKey();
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
