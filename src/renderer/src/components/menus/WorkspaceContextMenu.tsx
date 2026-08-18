import { FilePlus2, FolderPlus } from "lucide-react";
import type { ReactElement } from "react";
import type { CreateObjectKind } from "../../../../shared/types.js";
import { ContextMenuGroup, ContextMenuItem } from "../ui/context-menu.js";
import { ContextMenuFrame, type MenuPosition } from "./ContextMenuFrame.js";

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
