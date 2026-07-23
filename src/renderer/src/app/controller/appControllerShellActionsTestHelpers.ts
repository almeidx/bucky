import type { AppControllerShellActionsInput } from "./appControllerShellActionTypes.js";
import {
  createShellActionRefs,
  type ShellActionRefs,
} from "./appControllerShellActionRefsTestHelpers.js";

export function createShellActionsInputHarness(): {
  input: AppControllerShellActionsInput;
  refs: ShellActionRefs;
} {
  const refs = createShellActionRefs();
  return {
    input: {
      browserActions: {
        browserNavigationActions: {
          openFolderInNewTab: refs.openFolderInNewTab,
        },
        browserPanelActions: refs.browserPanelActions,
        loadAllActions: { confirmLoadAll: refs.confirmLoadAll },
        objectDetailsActions: {
          cancelPreview: refs.cancelPreview,
          closePreviewOverlay: refs.closePreviewOverlay,
          openMetadataDialog: refs.openMetadataDialog,
          openPresignDialog: refs.openPresignDialog,
          openTagsDialog: refs.openTagsDialog,
          previewObject: refs.previewObject,
        },
        regionAdoptionActions: { confirmRegionAdoption: refs.confirmRegionAdoption },
        sidebarNavigationActions: {
          chooseBucket: refs.chooseBucket,
          openBucketInNewTab: refs.openBucketInNewTab,
        },
      },
      bucketActions: {
        deleteActions: {
          confirmDeleteBucket: refs.confirmDeleteBucket,
          requestDeleteBucket: refs.requestDeleteBucket,
        },
      },
      chromeActions: {
        diagnosticsActions: { setVerboseLogging: refs.setVerboseLogging },
        layoutActions: {
          setDiagnosticsOpen: refs.setDiagnosticsOpen,
          toggleTransferDrawer: refs.toggleTransferDrawer,
        },
        rowSoftCeilingActions: { confirmRowSoftCeiling: refs.confirmRowSoftCeiling },
      },
      clipboardActions: { copySelection: refs.copySelection, copyText: refs.copyText },
      connectionActions: {
        editorActions: {
          saveConnection: refs.saveConnection,
          testConnectionFromEditor: refs.testConnectionFromEditor,
        },
        importActions: {
          importCandidate: refs.importCandidate,
          loadImportCandidates: refs.loadImportCandidates,
        },
        manualBucketActions: { saveManualBucket: refs.saveManualBucket },
        removalActions: { confirmRemoveConnection: refs.confirmRemoveConnection },
        sidebarActions: refs.sidebarActions,
      },
      contextMenuActions: {
        runBucketContextMenuAction: refs.runBucketContextMenuAction,
        runContextMenuAction: refs.runContextMenuAction,
      },
      objectActions: {
        confirmDelete: refs.confirmDelete,
        confirmMetadata: refs.confirmMetadata,
        confirmPresign: refs.confirmPresign,
        confirmRename: refs.confirmRename,
        confirmTags: refs.confirmTags,
        inspectorPanelActions: refs.inspectorPanelActions,
        openRenameDialog: refs.openRenameDialog,
        calculateFolderSize: refs.calculateFolderSize,
        requestDelete: refs.requestDelete,
      },
      paletteActions: { runPaletteAction: refs.runPaletteAction },
      transferActions: {
        activityActions: refs.transferActivityActions,
        chooseDownloadDestination: refs.chooseDownloadDestination,
        chooseDownloadFileDestination: refs.chooseDownloadFileDestination,
        confirmDownload: refs.confirmDownload,
        confirmUpload: refs.confirmUpload,
        handleUploadDragLeave: refs.handleUploadDragLeave,
        handleUploadDragOver: refs.handleUploadDragOver,
        handleUploadDrop: refs.handleUploadDrop,
        requestDownload: refs.requestDownload,
      },
      workspaceTopBarActions: refs.workspaceTopBarActions,
    } as unknown as AppControllerShellActionsInput,
    refs,
  };
}
