import type { ReactElement } from "react";
import type { BucketContextMenuState } from "../../state/contextMenuStore.js";
import {
  bindBucketContextMenuActions,
  type AppContextMenuBindings,
} from "./appContextMenuBindings.js";
import { BucketContextMenu } from "./BucketContextMenu.js";
import { buildBucketContextMenuModel } from "./bucketContextMenuModel.js";

interface AppBucketContextMenuProps {
  bindings: AppContextMenuBindings;
  bucketContextMenu: BucketContextMenuState;
  onClose(): void;
}

export function AppBucketContextMenu({
  bindings,
  bucketContextMenu,
  onClose,
}: AppBucketContextMenuProps): ReactElement {
  return (
    <BucketContextMenu
      position={bucketContextMenu}
      model={buildBucketContextMenuModel(bucketContextMenu.bucket)}
      onClose={onClose}
      {...bindBucketContextMenuActions(bindings)}
    />
  );
}
