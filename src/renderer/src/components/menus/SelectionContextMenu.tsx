import { Fragment, type ReactElement } from "react";
import type { ObjectRow } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import {
  useDownloadAttempt,
  useFolderSizeRequestLifecycle,
} from "../../state/requestLifecycleStore.js";
import {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
} from "../ui/context-menu.js";
import { Spinner } from "../ui/spinner.js";
import {
  captureActiveElement,
  rememberObjectOperationReturnFocus,
} from "../dialogs/dialogReturnFocus.js";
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

interface SelectionContextMenuItemsProps extends SelectionContextMenuActionHandlers {
  dismissBeforeAction?(): void;
  runAfterDismissal?(action: () => void, rememberReturnFocus: boolean): void;
  selectedRows: ObjectRow[];
  source?: DialogSource;
}

export function SelectionContextMenuItems({
  dismissBeforeAction,
  runAfterDismissal,
  selectedRows,
  source,
  onDownload,
  onDownloadOptions,
  onRename,
  onCopyRemote,
  onDelete,
  onCopyKeys,
  onCopyPublicUrl,
  onCopyUris,
  onCalculateSize,
  onPreview,
  onTags,
  onMetadata,
  onOpenNewTab,
  onPresign,
}: SelectionContextMenuItemsProps): ReactElement {
  const requestLifecycle = useFolderSizeRequestLifecycle();
  const downloadPending = Boolean(useDownloadAttempt());
  const model = buildSelectionContextMenuModel(selectedRows, {
    bucket: source?.bucket,
    downloadPending,
    prefixRequests: requestLifecycle.folderSizePrefixRequests,
    source,
  });
  const run = (action: () => void, afterDismissal = false, rememberReturnFocus = false) => {
    dismissBeforeAction?.();
    const runAction = () => {
      if (rememberReturnFocus) {
        rememberObjectOperationReturnFocus(captureActiveElement());
      }
      action();
    };
    if (afterDismissal) {
      if (runAfterDismissal) {
        runAfterDismissal(action, rememberReturnFocus);
      } else {
        // Let Base UI release the menu's modal listeners before opening the preview dialog.
        window.setTimeout(runAction, 0);
      }
    } else {
      runAction();
    }
  };
  const actions = {
    onCalculateSize,
    onCopyKeys,
    onCopyRemote,
    onCopyPublicUrl,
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
                aria-busy={item.pending || undefined}
                disabled={Boolean(item.disabled || item.disabledReason)}
                variant={item.id === "delete" ? "destructive" : "default"}
                onClick={() =>
                  run(
                    selectionContextMenuAction(item, actions),
                    item.id === "preview" ||
                      (Boolean(runAfterDismissal) && selectionActionOpensOverlay(item.id)),
                    item.id === "copy-remote" || item.id === "rename",
                  )
                }
              >
                {item.pending ? (
                  <Spinner aria-hidden="true" />
                ) : (
                  <SelectionContextMenuItemIcon item={item} />
                )}
                {item.label}
                {item.disabledReason && (
                  <ContextMenuShortcut>{item.disabledReason}</ContextMenuShortcut>
                )}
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
  source,
  onClose,
  onDownload,
  onDownloadOptions,
  onRename,
  onCopyRemote,
  onDelete,
  onCopyKeys,
  onCopyPublicUrl,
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
  source?: DialogSource;
  onClose(): void;
}): ReactElement {
  return (
    <ContextMenuFrame ariaLabel="Selection actions" position={position} onClose={onClose}>
      <SelectionContextMenuItems
        dismissBeforeAction={onClose}
        selectedRows={selectedRows}
        source={source}
        onCalculateSize={onCalculateSize}
        onCopyKeys={onCopyKeys}
        onCopyRemote={onCopyRemote}
        onCopyPublicUrl={onCopyPublicUrl}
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
