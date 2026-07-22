import { type ReactElement } from "react";
import { ContextMenuGroup, ContextMenuItem } from "../ui/context-menu.js";
import {
  bucketContextMenuAction,
  type BucketContextMenuActionHandlers,
} from "./bucketContextMenuActions.js";
import type { BucketContextMenuModel } from "./bucketContextMenuModel.js";
import { BucketContextMenuItemIcon } from "./BucketContextMenuItemIcon.js";
import { ContextMenuFrame, type MenuPosition } from "./ContextMenuFrame.js";

export function BucketContextMenu({
  position,
  model,
  onClose,
  onOpen,
  onOpenNewTab,
  onCopyName,
  onDelete,
}: BucketContextMenuActionHandlers & {
  position: MenuPosition;
  model: BucketContextMenuModel;
  onClose(): void;
}): ReactElement {
  const run = (action: () => void) => {
    onClose();
    action();
  };
  const actions = { onCopyName, onDelete, onOpen, onOpenNewTab };

  return (
    <ContextMenuFrame ariaLabel="Bucket actions" position={position} onClose={onClose}>
      <ContextMenuGroup>
        {model.items.map((item) => (
          <ContextMenuItem
            key={item.id}
            closeOnClick={false}
            variant={item.id === "delete" ? "destructive" : "default"}
            onClick={() => run(bucketContextMenuAction(item, actions))}
          >
            <BucketContextMenuItemIcon item={item} />
            {item.label}
          </ContextMenuItem>
        ))}
      </ContextMenuGroup>
    </ContextMenuFrame>
  );
}
