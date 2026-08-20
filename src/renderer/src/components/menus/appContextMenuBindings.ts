import type { BucketContextMenuState } from "../../state/contextMenuStore.js";
import type { AppContextMenuBindings } from "./appContextMenuBindingTypes.js";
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

export function bindBucketContextMenuActions(
  {
    chooseBucket,
    copyText,
    openBucketInNewTab,
    requestDeleteBucket,
    runBucketContextMenuAction,
  }: AppContextMenuBindings,
  menu: BucketContextMenuState | undefined,
): BucketContextMenuActionHandlers {
  const run = (action: (open: BucketContextMenuState) => void): void =>
    runBucketContextMenuAction(menu, action);

  return {
    onCopyName: () =>
      run((menu) => {
        void copyText("Copy bucket name", menu.bucket.name, menu.source);
      }),
    onDelete: () => run((menu) => requestDeleteBucket(menu.bucket, menu.source)),
    onOpen: () =>
      run((menu) => {
        void chooseBucket(menu.bucket.name);
      }),
    onOpenNewTab: () =>
      run((menu) => {
        void openBucketInNewTab(menu.bucket.name);
      }),
  };
}
