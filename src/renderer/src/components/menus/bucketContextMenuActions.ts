import type { BucketContextMenuItem } from "./bucketContextMenuModel.js";

export interface BucketContextMenuActionHandlers {
  onCopyName(): void;
  onDelete(): void;
  onOpen(): void;
  onOpenNewTab(): void;
}

export function bucketContextMenuAction(
  item: BucketContextMenuItem,
  actions: BucketContextMenuActionHandlers,
): () => void {
  switch (item.id) {
    case "copy-name":
      return actions.onCopyName;
    case "delete-provider":
    case "remove-pinned":
      return actions.onDelete;
    case "open":
      return actions.onOpen;
    case "open-new-tab":
      return actions.onOpenNewTab;
  }
}
