import { createContext, useContext, type ReactElement, type ReactNode } from "react";
import { useBucketContextMenu, useContextMenu } from "../../state/contextMenuStore.js";
import { AppBucketContextMenu } from "./AppBucketContextMenu.js";
import { type AppContextMenuBindings } from "./appContextMenuBindings.js";
import { AppSelectionContextMenu } from "./AppSelectionContextMenu.js";

export interface AppContextMenuLayerProps extends AppContextMenuBindings {
  children?: ReactNode;
  closeBucketContextMenu(): void;
  closeContextMenu(): void;
}

type AppContextMenuLayerValue = Omit<AppContextMenuLayerProps, "children">;

const AppContextMenuLayerContext = createContext<AppContextMenuLayerValue | undefined>(undefined);

export function useOptionalAppContextMenuLayer(): AppContextMenuLayerValue | undefined {
  return useContext(AppContextMenuLayerContext);
}

export function useAppContextMenuLayer(): AppContextMenuLayerValue {
  const value = useOptionalAppContextMenuLayer();
  if (!value) {
    throw new Error("useAppContextMenuLayer must be used within AppContextMenuLayer");
  }
  return value;
}

export function AppContextMenuLayer({
  children,
  closeBucketContextMenu,
  closeContextMenu,
  ...menuBindings
}: AppContextMenuLayerProps): ReactElement {
  const bucketContextMenu = useBucketContextMenu();
  const contextMenu = useContextMenu();

  return (
    <AppContextMenuLayerContext.Provider
      value={{
        ...menuBindings,
        closeBucketContextMenu,
        closeContextMenu,
      }}
    >
      {children}
      {contextMenu && !contextMenu.triggerId && (
        <AppSelectionContextMenu
          bindings={menuBindings}
          contextMenu={contextMenu}
          onClose={closeContextMenu}
        />
      )}
      {bucketContextMenu && !bucketContextMenu.triggerId && (
        <AppBucketContextMenu
          bindings={menuBindings}
          bucketContextMenu={bucketContextMenu}
          onClose={closeBucketContextMenu}
        />
      )}
    </AppContextMenuLayerContext.Provider>
  );
}
