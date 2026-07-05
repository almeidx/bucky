import type { ReactElement } from "react";
import { useBucketContextMenu, useContextMenu } from "../../state/contextMenuStore.js";
import { AppBucketContextMenu } from "./AppBucketContextMenu.js";
import { type AppContextMenuBindings } from "./appContextMenuBindings.js";
import { AppSelectionContextMenu } from "./AppSelectionContextMenu.js";

interface AppContextMenuLayerProps extends AppContextMenuBindings {
  closeBucketContextMenu(): void;
  closeContextMenu(): void;
}

export function AppContextMenuLayer({
  closeBucketContextMenu,
  closeContextMenu,
  ...menuBindings
}: AppContextMenuLayerProps): ReactElement | undefined {
  const bucketContextMenu = useBucketContextMenu();
  const contextMenu = useContextMenu();

  if (!contextMenu && !bucketContextMenu) {
    return undefined;
  }

  return (
    <>
      {contextMenu && (
        <AppSelectionContextMenu
          bindings={menuBindings}
          contextMenu={contextMenu}
          onClose={closeContextMenu}
        />
      )}
      {bucketContextMenu && (
        <AppBucketContextMenu
          bindings={menuBindings}
          bucketContextMenu={bucketContextMenu}
          onClose={closeBucketContextMenu}
        />
      )}
    </>
  );
}
