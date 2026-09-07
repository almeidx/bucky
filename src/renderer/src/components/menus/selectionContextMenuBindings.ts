import type { ContextMenuState } from "../../state/contextMenuStore.js";
import type { AppContextMenuBindings } from "./appContextMenuBindingTypes.js";
import type { SelectionContextMenuActionHandlers } from "./selectionContextMenuActions.js";

export type { SelectionContextMenuActionHandlers } from "./selectionContextMenuActions.js";

export function bindSelectionContextMenuActions(
  {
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
  }: AppContextMenuBindings,
  menu: ContextMenuState | undefined,
): SelectionContextMenuActionHandlers {
  const run = (action: (open: ContextMenuState) => void): void =>
    runContextMenuAction(menu, action);

  return {
    onCopyKeys: () => run((menu) => void copySelection("key", menu.rows, menu.source)),
    onCopyRemote: () => run((menu) => openCopyDialog(menu.rows, menu.source)),
    onCopyPublicUrl: () => run((menu) => void copySelection("public-url", menu.rows, menu.source)),
    onCopyUris: () => run((menu) => void copySelection("uri", menu.rows, menu.source)),
    onCalculateSize: () =>
      run((menu) => {
        void calculateFolderSize(menu.rows, menu.source);
      }),
    onDelete: () => run((menu) => void requestDelete(menu.rows, menu.source)),
    onDownload: () => run((menu) => void requestDownload(false, menu.rows, menu.source)),
    onDownloadOptions: () => run((menu) => void requestDownload(true, menu.rows, menu.source)),
    onMetadata: (key) => run(() => void openMetadataDialog(key)),
    onOpenNewTab: (prefix) =>
      run((menu) => {
        const row = menu.rows.find(
          (candidate) => candidate.type === "prefix" && candidate.key === prefix,
        );
        if (row) {
          void openFolderInNewTab(row);
        }
      }),
    onPresign: (key) => run(() => void openPresignDialog(key)),
    onPreview: (key) => run(() => void previewObject(key)),
    onRename: () => run((menu) => openRenameDialog(menu.rows, menu.source)),
    onTags: (key) => run(() => void openTagsDialog(key)),
  };
}
