import { FilePlus2, FolderPlus } from "lucide-react";
import { createContext, type ReactElement, type ReactNode, useContext } from "react";
import type { CreateObjectKind } from "../../../../shared/types.js";
import {
  type BucketContextMenuState,
  type ContextMenuState,
  useContextMenuState,
  type WorkspaceContextMenuState,
} from "../../state/contextMenuStore.js";
import { ContextMenuGroup, ContextMenuItem } from "../ui/context-menu.js";
import { BucketContextMenu } from "./BucketContextMenu.js";
import { ContextMenuFrame, type MenuPosition } from "./ContextMenuFrame.js";
import { SelectionContextMenu } from "./SelectionContextMenu.js";
import {
  type AppContextMenuBindings,
  bindBucketContextMenuActions,
  bindSelectionContextMenuActions,
} from "./appContextMenuBindings.js";
import { buildBucketContextMenuModel } from "./bucketContextMenuModel.js";

export interface AppContextMenuLayerProps extends AppContextMenuBindings {
  children?: ReactNode;
  closeBucketContextMenu(): void;
  closeContextMenu(): void;
  closeWorkspaceContextMenu(): void;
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
  closeWorkspaceContextMenu,
  ...menuBindings
}: AppContextMenuLayerProps): ReactElement {
  const { bucketContextMenu, contextMenu, workspaceContextMenu } = useContextMenuState();

  return (
    <AppContextMenuLayerContext.Provider
      value={{
        ...menuBindings,
        closeBucketContextMenu,
        closeContextMenu,
        closeWorkspaceContextMenu,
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
      {workspaceContextMenu && (
        <AppWorkspaceContextMenu
          bindings={menuBindings}
          contextMenu={workspaceContextMenu}
          onClose={closeWorkspaceContextMenu}
        />
      )}
    </AppContextMenuLayerContext.Provider>
  );
}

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
      {...bindBucketContextMenuActions(bindings, bucketContextMenu)}
    />
  );
}

interface AppSelectionContextMenuProps {
  bindings: AppContextMenuBindings;
  contextMenu: ContextMenuState;
  onClose(): void;
}

export function AppSelectionContextMenu({
  bindings,
  contextMenu,
  onClose,
}: AppSelectionContextMenuProps): ReactElement {
  return (
    <SelectionContextMenu
      position={contextMenu}
      selectedRows={contextMenu.rows}
      source={contextMenu.source}
      onClose={onClose}
      {...bindSelectionContextMenuActions(bindings, contextMenu)}
    />
  );
}

export function AppWorkspaceContextMenu({
  bindings,
  contextMenu,
  onClose,
}: {
  bindings: AppContextMenuBindings;
  contextMenu: WorkspaceContextMenuState;
  onClose(): void;
}): ReactElement {
  return (
    <WorkspaceContextMenu
      position={contextMenu}
      onClose={onClose}
      onCreate={(kind) => bindings.openCreateObjectDialog(kind, contextMenu.source)}
    />
  );
}

export function WorkspaceContextMenu({
  onClose,
  onCreate,
  position,
}: {
  onClose(): void;
  onCreate(kind: CreateObjectKind): void;
  position: MenuPosition;
}): ReactElement {
  const runAfterDismissal = (kind: CreateObjectKind): void => {
    onClose();
    window.setTimeout(() => onCreate(kind), 0);
  };

  return (
    <ContextMenuFrame ariaLabel="Empty file list actions" position={position} onClose={onClose}>
      <ContextMenuGroup>
        <ContextMenuItem closeOnClick={false} onClick={() => runAfterDismissal("folder")}>
          <FolderPlus />
          New Folder
        </ContextMenuItem>
        <ContextMenuItem closeOnClick={false} onClick={() => runAfterDismissal("text-file")}>
          <FilePlus2 />
          New Text File
        </ContextMenuItem>
      </ContextMenuGroup>
    </ContextMenuFrame>
  );
}
