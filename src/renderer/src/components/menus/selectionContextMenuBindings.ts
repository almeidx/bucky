import type { AppContextMenuBindings } from "./appContextMenuBindingTypes.js";
import type { SelectionContextMenuActionHandlers } from "./selectionContextMenuActions.js";

export type { SelectionContextMenuActionHandlers } from "./selectionContextMenuActions.js";

export function bindSelectionContextMenuActions({
  calculateFolderSize,
  copySelection,
  openCopyDialog,
  openFolderInNewTab,
  openMetadataDialog,
  openPresignDialog,
  openRenameDialog,
  openTagsDialog,
  previewObject,
  requestDelete,
  requestDownload,
  runContextMenuAction,
}: AppContextMenuBindings): SelectionContextMenuActionHandlers {
  return {
    onCopyKeys: () =>
      runContextMenuAction((menu) => void copySelection("key", menu.rows, menu.source)),
    onCopyRemote: () => runContextMenuAction((menu) => openCopyDialog(menu.rows, menu.source)),
    onCopyUris: () =>
      runContextMenuAction((menu) => void copySelection("uri", menu.rows, menu.source)),
    onCalculateSize: (prefix) =>
      runContextMenuAction((menu) => {
        const row = menu.rows.find(
          (candidate) => candidate.type === "prefix" && candidate.key === prefix,
        );
        if (row) {
          void calculateFolderSize(row);
        }
      }),
    onDelete: () => runContextMenuAction((menu) => void requestDelete(menu.rows, menu.source)),
    onDownload: () =>
      runContextMenuAction((menu) => void requestDownload(false, menu.rows, menu.source)),
    onDownloadOptions: () =>
      runContextMenuAction((menu) => void requestDownload(true, menu.rows, menu.source)),
    onMetadata: (key) => runContextMenuAction(() => void openMetadataDialog(key)),
    onOpenNewTab: (prefix) =>
      runContextMenuAction((menu) => {
        const row = menu.rows.find(
          (candidate) => candidate.type === "prefix" && candidate.key === prefix,
        );
        if (row) {
          void openFolderInNewTab(row);
        }
      }),
    onPresign: (key) => runContextMenuAction(() => void openPresignDialog(key)),
    onPreview: (key) => runContextMenuAction(() => void previewObject(key)),
    onRename: () => runContextMenuAction((menu) => openRenameDialog(menu.rows, menu.source)),
    onTags: (key) => runContextMenuAction(() => void openTagsDialog(key)),
  };
}
