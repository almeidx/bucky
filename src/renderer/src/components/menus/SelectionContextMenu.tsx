import { Fragment, type ReactElement } from "react";
import type { ObjectRow } from "../../../../shared/types.js";
import { ContextMenuGroup, ContextMenuItem, ContextMenuSeparator } from "../ui/context-menu.js";
import { ContextMenuFrame, type MenuPosition } from "./ContextMenuFrame.js";
import {
  selectionContextMenuAction,
  type SelectionContextMenuActionHandlers,
} from "./selectionContextMenuActions.js";
import { SelectionContextMenuItemIcon } from "./SelectionContextMenuItemIcon.js";
import {
  buildSelectionContextMenuModel,
  type SelectionContextMenuItem,
} from "./selectionContextMenuModel.js";

export type { MenuPosition } from "./ContextMenuFrame.js";

interface SelectionContextMenuItemsProps extends SelectionContextMenuActionHandlers {
  dismissBeforeAction?(): void;
  runAfterDismissal?(action: () => void): void;
  selectedRows: ObjectRow[];
}

export function SelectionContextMenuItems({
  dismissBeforeAction,
  runAfterDismissal,
  selectedRows,
  onDownload,
  onDownloadOptions,
  onRename,
  onCopyRemote,
  onDelete,
  onCopyKeys,
  onCopyUris,
  onCalculateSize,
  onPreview,
  onTags,
  onMetadata,
  onOpenNewTab,
  onPresign,
}: SelectionContextMenuItemsProps): ReactElement {
  const model = buildSelectionContextMenuModel(selectedRows);
  const run = (action: () => void, afterDismissal = false) => {
    dismissBeforeAction?.();
    if (afterDismissal) {
      if (runAfterDismissal) {
        runAfterDismissal(action);
      } else {
        // Let Base UI release the menu's modal listeners before opening the preview dialog.
        window.setTimeout(action, 0);
      }
    } else {
      action();
    }
  };
  const actions = {
    onCalculateSize,
    onCopyKeys,
    onCopyRemote,
    onCopyUris,
    onDelete,
    onDownload,
    onDownloadOptions,
    onMetadata,
    onOpenNewTab,
    onPresign,
    onPreview,
    onRename,
    onTags,
  };

  return (
    <>
      {model.sections.map((section, sectionIndex) => (
        <Fragment key={sectionIndex}>
          {sectionIndex > 0 && <ContextMenuSeparator />}
          <ContextMenuGroup>
            {section.map((item) => (
              <ContextMenuItem
                key={item.id}
                {...(dismissBeforeAction ? { closeOnClick: false } : {})}
                variant={item.id === "delete" ? "destructive" : "default"}
                onClick={() =>
                  run(
                    selectionContextMenuAction(item, actions),
                    item.id === "preview" ||
                      (Boolean(runAfterDismissal) && selectionActionOpensOverlay(item.id)),
                  )
                }
              >
                <SelectionContextMenuItemIcon item={item} />
                {item.label}
              </ContextMenuItem>
            ))}
          </ContextMenuGroup>
        </Fragment>
      ))}
    </>
  );
}

function selectionActionOpensOverlay(itemId: SelectionContextMenuItem["id"]): boolean {
  return (
    itemId === "copy-remote" ||
    itemId === "delete" ||
    itemId === "download-options" ||
    itemId === "metadata" ||
    itemId === "presign" ||
    itemId === "rename" ||
    itemId === "tags"
  );
}

export function SelectionContextMenu({
  position,
  selectedRows,
  onClose,
  onDownload,
  onDownloadOptions,
  onRename,
  onCopyRemote,
  onDelete,
  onCopyKeys,
  onCopyUris,
  onCalculateSize,
  onPreview,
  onTags,
  onMetadata,
  onOpenNewTab,
  onPresign,
}: SelectionContextMenuActionHandlers & {
  position: MenuPosition;
  selectedRows: ObjectRow[];
  onClose(): void;
}): ReactElement {
  return (
    <ContextMenuFrame ariaLabel="Selection actions" position={position} onClose={onClose}>
      <SelectionContextMenuItems
        dismissBeforeAction={onClose}
        selectedRows={selectedRows}
        onCalculateSize={onCalculateSize}
        onCopyKeys={onCopyKeys}
        onCopyRemote={onCopyRemote}
        onCopyUris={onCopyUris}
        onDelete={onDelete}
        onDownload={onDownload}
        onDownloadOptions={onDownloadOptions}
        onMetadata={onMetadata}
        onOpenNewTab={onOpenNewTab}
        onPresign={onPresign}
        onPreview={onPreview}
        onRename={onRename}
        onTags={onTags}
      />
    </ContextMenuFrame>
  );
}
