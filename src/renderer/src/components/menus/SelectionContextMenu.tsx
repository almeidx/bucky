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
  onPresign,
}: SelectionContextMenuActionHandlers & {
  position: MenuPosition;
  selectedRows: ObjectRow[];
  onClose(): void;
}): ReactElement {
  const model = buildSelectionContextMenuModel(selectedRows);
  const run = (action: () => void) => {
    onClose();
    action();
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
                onClick={() => run(selectionContextMenuAction(item, actions))}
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
