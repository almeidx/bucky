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
    <ContextMenuFrame ariaLabel="Bucket actions" position={position}>
      {model.items.map((item) => (
        <AppButton
          key={item.id}
          role="menuitem"
          tabIndex={-1}
          onClick={() => run(bucketContextMenuAction(item, actions))}
        >
          <BucketContextMenuItemIcon item={item} />
          {item.label}
        </AppButton>
      ))}
    </ContextMenuFrame>
  );
}
