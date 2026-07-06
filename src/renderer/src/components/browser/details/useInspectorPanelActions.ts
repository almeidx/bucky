import type { HeadObjectDetails } from "../../../../../shared/types.js";

export interface InspectorPanelActionsOptions {
  inspector?: HeadObjectDetails;
  copyBucketName(): void | Promise<void>;
  copyInspectorRawKey(): void | Promise<void>;
  copyInspectorS3Uri(): void | Promise<void>;
  copySelection(kind: "key" | "uri"): void | Promise<void>;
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
  onTags(): void;
}

export function useInspectorPanelActions({
  inspector,
  copyBucketName,
  copyInspectorRawKey,
  copyInspectorS3Uri,
  copySelection,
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
    onCopyRawKey: () => void copyInspectorRawKey(),
    onCopyS3Uri: () => void copyInspectorS3Uri(),
    onCopyUris: () => void copySelection("uri"),
    onDelete: () => void requestDelete(),
    onDownload: () => void requestDownload(),
    onMetadata: () => {
      if (inspector) {
        void openMetadataDialog(inspector.key);
      }
    },
    onPresign: () => {
      if (inspector) {
        void openPresignDialog(inspector.key);
      }
    },
    onPreview: () => {
      if (inspector) {
        void previewObject(inspector.key);
      }
    },
    onRename: () => openRenameDialog(),
    onTags: () => {
      if (inspector) {
        void openTagsDialog(inspector.key);
      }
    },
  };
}
