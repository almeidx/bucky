import type { ReactElement } from "react";
import type { ContextMenuState } from "../../state/contextMenuStore.js";
import {
  bindSelectionContextMenuActions,
  type AppContextMenuBindings,
} from "./appContextMenuBindings.js";
import { SelectionContextMenu } from "./SelectionContextMenu.js";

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
      onClose={onClose}
      {...bindSelectionContextMenuActions(bindings)}
    />
  );
}
