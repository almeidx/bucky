import { ContextMenu } from "@base-ui/react/context-menu";
import { Fragment, type ReactElement } from "react";
import type { ObjectRow } from "../../../../shared/types.js";
import { AppButton } from "../ui/AppButton.js";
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
          {sectionIndex > 0 && <ContextMenu.Separator className="context-menu-separator" />}
          {section.map((item) => (
            <ContextMenu.Item
              key={item.id}
              closeOnClick={false}
              nativeButton
              render={<AppButton />}
              onClick={() => run(selectionContextMenuAction(item, actions))}
            >
              <SelectionContextMenuItemIcon item={item} />
              {item.label}
            </ContextMenu.Item>
          ))}
        </Fragment>
      ))}
    </ContextMenuFrame>
  );
}
