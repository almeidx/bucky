import { ContextMenu } from "@base-ui/react/context-menu";
import { type ReactElement } from "react";
import { AppButton } from "../ui/AppButton.js";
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
      {model.items.map((item) => (
        <ContextMenu.Item
          key={item.id}
          closeOnClick={false}
          nativeButton
          render={<AppButton />}
          onClick={() => run(bucketContextMenuAction(item, actions))}
        >
          <BucketContextMenuItemIcon item={item} />
          {item.label}
        </ContextMenu.Item>
      ))}
    </ContextMenuFrame>
  );
}
