import {
  closeBucketContextMenu,
  closeContextMenu,
  closeWorkspaceContextMenu,
} from "../../state/contextMenuStore.js";
import type {
  AppControllerShellActions,
  AppControllerShellActionsInput,
} from "./appControllerShellActionTypes.js";

export function buildShellContextMenuActions({
  browserActions,
  bucketActions,
  clipboardActions,
  contextMenuActions,
  objectActions,
  transferActions,
}: AppControllerShellActionsInput): AppControllerShellActions["contextMenus"] {
  return {
    closeBucketContextMenu,
    closeContextMenu,
    closeWorkspaceContextMenu,
    calculateFolderSize: objectActions.calculateFolderSize,
    copySelection: clipboardActions.copySelection,
    copyText: clipboardActions.copyText,
    openBucketInNewTab: browserActions.sidebarNavigationActions.openBucketInNewTab,
    openCreateObjectDialog: objectActions.openCreateObjectDialog,
    openFolderInNewTab: browserActions.browserNavigationActions.openFolderInNewTab,
    openMetadataDialog: browserActions.objectDetailsActions.openMetadataDialog,
    openPresignDialog: browserActions.objectDetailsActions.openPresignDialog,
    openRenameDialog: objectActions.openRenameDialog,
    openTagsDialog: browserActions.objectDetailsActions.openTagsDialog,
    previewObject: browserActions.objectDetailsActions.previewObject,
    requestDelete: objectActions.requestDelete,
    requestDeleteBucket: bucketActions.deleteActions.requestDeleteBucket,
    requestDownload: transferActions.requestDownload,
    runBucketContextMenuAction: contextMenuActions.runBucketContextMenuAction,
    runContextMenuAction: contextMenuActions.runContextMenuAction,
    chooseBucket: browserActions.sidebarNavigationActions.chooseBucket,
  };
}
