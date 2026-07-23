import { Fragment, type ReactElement } from "react";
import type { ObjectRow } from "../../../../shared/types.js";
import { ContextMenuGroup, ContextMenuItem, ContextMenuSeparator } from "../ui/context-menu.js";
import { ContextMenuFrame, type MenuPosition } from "./ContextMenuFrame.js";
import {
  selectionContextMenuAction,
  type SelectionContextMenuActionHandlers,
} from "./selectionContextMenuActions.js";
import { SelectionContextMenuItemIcon } from "./SelectionContextMenuItemIcon.js";
import { buildSelectionContextMenuModel } from "./selectionContextMenuModel.js";

export type { MenuPosition } from "./ContextMenuFrame.js";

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
  const model = buildSelectionContextMenuModel(selectedRows);
  const run = (action: () => void, afterDismissal = false) => {
    onClose();
    if (afterDismissal) {
      // Let Base UI release the menu's modal listeners before opening the preview dialog.
      window.setTimeout(action, 0);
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
    <ContextMenuFrame ariaLabel="Selection actions" position={position} onClose={onClose}>
      {model.sections.map((section, sectionIndex) => (
        <Fragment key={sectionIndex}>
          {sectionIndex > 0 && <ContextMenuSeparator />}
          <ContextMenuGroup>
            {section.map((item) => (
              <ContextMenuItem
                key={item.id}
                closeOnClick={false}
                variant={item.id === "delete" ? "destructive" : "default"}
                onClick={() =>
                  run(selectionContextMenuAction(item, actions), item.id === "preview")
                }
              >
                <SelectionContextMenuItemIcon item={item} />
                {item.label}
              </ContextMenuItem>
            ))}
          </ContextMenuGroup>
        </Fragment>
      ))}
    </ContextMenuFrame>
  );
}
