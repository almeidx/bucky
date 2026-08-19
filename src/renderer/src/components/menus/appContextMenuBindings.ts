import { type AppContextMenuBindings } from "./appContextMenuBindingTypes.js";
export type { AppContextMenuBindings } from "./appContextMenuBindingTypes.js";
export {
  bindSelectionContextMenuActions,
  type SelectionContextMenuActionHandlers,
} from "./selectionContextMenuBindings.js";

export interface BucketContextMenuActionHandlers {
  onCopyName(): void;
  onDelete(): void;
  onOpen(): void;
  onOpenNewTab(): void;
}

export function bindBucketContextMenuActions({
  chooseBucket,
  copyText,
  openBucketInNewTab,
  requestDeleteBucket,
  runBucketContextMenuAction,
}: AppContextMenuBindings): BucketContextMenuActionHandlers {
  return {
    onCopyName: () =>
      runBucketContextMenuAction((menu) => {
        void copyText("Copy bucket name", menu.bucket.name, menu.source);
      }),
    onDelete: () =>
      runBucketContextMenuAction((menu) => requestDeleteBucket(menu.bucket, menu.source)),
    onOpen: () =>
      runBucketContextMenuAction((menu) => {
        void chooseBucket(menu.bucket.name);
      }),
    onOpenNewTab: () =>
      runBucketContextMenuAction((menu) => {
        void openBucketInNewTab(menu.bucket.name);
      }),
  };
}
