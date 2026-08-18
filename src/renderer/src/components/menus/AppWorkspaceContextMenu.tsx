import type { ReactElement } from "react";
import type { WorkspaceContextMenuState } from "../../state/contextMenuStore.js";
import type { AppContextMenuBindings } from "./appContextMenuBindings.js";
import { WorkspaceContextMenu } from "./WorkspaceContextMenu.js";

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
