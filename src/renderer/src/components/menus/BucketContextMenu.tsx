import { Fragment, type ReactElement } from "react";
import { ContextMenuGroup, ContextMenuItem, ContextMenuSeparator } from "../ui/context-menu.js";
import {
  bucketContextMenuAction,
  type BucketContextMenuActionHandlers,
} from "./bucketContextMenuActions.js";
import type { BucketContextMenuModel } from "./bucketContextMenuModel.js";
import { BucketContextMenuItemIcon } from "./BucketContextMenuItemIcon.js";
import { ContextMenuFrame, type MenuPosition } from "./ContextMenuFrame.js";

interface BucketContextMenuItemsProps extends BucketContextMenuActionHandlers {
  dismissBeforeAction?(): void;
  model: BucketContextMenuModel;
  runAfterDismissal?(action: () => void): void;
}

export function BucketContextMenuItems({
  dismissBeforeAction,
  model,
  runAfterDismissal,
  onOpen,
  onOpenNewTab,
  onCopyName,
  onDelete,
}: BucketContextMenuItemsProps): ReactElement {
  const run = (action: () => void) => {
    dismissBeforeAction?.();
    action();
  };
  const actions = { onCopyName, onDelete, onOpen, onOpenNewTab };

  return (
    <>
      {model.groups.map((group, index) => (
        <Fragment key={group.id}>
          {index > 0 && <ContextMenuSeparator />}
          <ContextMenuGroup>
            {group.items.map((item) => (
              <ContextMenuItem
                key={item.id}
                className="whitespace-nowrap"
                {...(dismissBeforeAction ? { closeOnClick: false } : {})}
                variant={item.id === "delete-provider" ? "destructive" : "default"}
                onClick={() => {
                  const action = bucketContextMenuAction(item, actions);
                  if (
                    (item.id === "delete-provider" || item.id === "remove-pinned") &&
                    runAfterDismissal
                  ) {
                    runAfterDismissal(action);
                  } else {
                    run(action);
                  }
                }}
              >
                <BucketContextMenuItemIcon item={item} />
                {item.label}
              </ContextMenuItem>
            ))}
          </ContextMenuGroup>
        </Fragment>
      ))}
    </>
  );
}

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
  return (
    <ContextMenuFrame
      ariaLabel={`Bucket actions for ${model.bucketName}`}
      position={position}
      onClose={onClose}
    >
      <BucketContextMenuItems
        dismissBeforeAction={onClose}
        model={model}
        onCopyName={onCopyName}
        onDelete={onDelete}
        onOpen={onOpen}
        onOpenNewTab={onOpenNewTab}
      />
    </ContextMenuFrame>
  );
}
