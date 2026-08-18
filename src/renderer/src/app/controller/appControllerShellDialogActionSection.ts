import type {
  AppControllerShellActions,
  AppControllerShellActionsInput,
} from "./appControllerShellActionTypes.js";

export function buildShellDialogActions({
  browserActions,
  bucketActions,
  chromeActions,
  clipboardActions,
  connectionActions,
  objectActions,
  transferActions,
}: AppControllerShellActionsInput): AppControllerShellActions["dialogs"] {
  return {
    confirmCreateObject: objectActions.confirmCreateObject,
    saveConnection: connectionActions.editorActions.saveConnection,
    confirmDelete: objectActions.confirmDelete,
    confirmRename: objectActions.confirmRename,
    confirmTags: objectActions.confirmTags,
    confirmMetadata: objectActions.confirmMetadata,
    confirmPresign: objectActions.confirmPresign,
    copyText: clipboardActions.copyText,
    chooseDownloadFileDestination: transferActions.chooseDownloadFileDestination,
    chooseDownloadDestination: transferActions.chooseDownloadDestination,
    confirmDownload: transferActions.confirmDownload,
    confirmUpload: transferActions.confirmUpload,
    confirmLoadAll: browserActions.loadAllActions.confirmLoadAll,
    confirmRowSoftCeiling: chromeActions.rowSoftCeilingActions.confirmRowSoftCeiling,
    confirmRegionAdoption: browserActions.regionAdoptionActions.confirmRegionAdoption,
    confirmRemoveConnection: connectionActions.removalActions.confirmRemoveConnection,
    confirmDeleteBucket: bucketActions.deleteActions.confirmDeleteBucket,
    importCandidate: connectionActions.importActions.importCandidate,
    loadImportCandidates: connectionActions.importActions.loadImportCandidates,
    saveManualBucket: connectionActions.manualBucketActions.saveManualBucket,
    testConnection: connectionActions.editorActions.testConnectionFromEditor,
  };
}
