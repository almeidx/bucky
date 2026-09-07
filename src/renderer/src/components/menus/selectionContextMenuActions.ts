import type { SelectionContextMenuItem } from "./selectionContextMenuModel.js";

export interface SelectionContextMenuActionHandlers {
  onCopyKeys(): void;
  onCopyRemote(): void;
  onCopyUris(): void;
  onCopyPublicUrl(): void;
  onCalculateSize(): void;
  onDelete(): void;
  onDownload(): void;
  onDownloadOptions(): void;
  onMetadata(key: string): void;
  onOpenNewTab(prefix: string): void;
  onPresign(key: string): void;
  onPreview(key: string): void;
  onRename(): void;
  onTags(key: string): void;
}

export function selectionContextMenuAction(
  item: SelectionContextMenuItem,
  actions: SelectionContextMenuActionHandlers,
): () => void {
  switch (item.id) {
    case "open-new-tab":
      return () => actions.onOpenNewTab(item.prefix);
    case "download":
      return actions.onDownload;
    case "download-options":
      return actions.onDownloadOptions;
    case "rename":
      return actions.onRename;
    case "copy-remote":
      return actions.onCopyRemote;
    case "calculate-size":
      return actions.onCalculateSize;
    case "delete":
      return actions.onDelete;
    case "copy-keys":
      return actions.onCopyKeys;
    case "copy-public-url":
      return actions.onCopyPublicUrl;
    case "copy-uris":
      return actions.onCopyUris;
    case "preview":
      return () => actions.onPreview(item.objectKey);
    case "tags":
      return () => actions.onTags(item.objectKey);
    case "metadata":
      return () => actions.onMetadata(item.objectKey);
    case "presign":
      return () => actions.onPresign(item.objectKey);
  }
}
