import { vi } from "vitest";
import type { ContextMenuProps, DiagnosticsProps, DialogProps } from "./appRenderPropsTestTypes.js";

export function contextMenuProps(): ContextMenuProps {
  return {
    closeBucketContextMenu: vi.fn<() => void>(),
    closeContextMenu: vi.fn<() => void>(),
    closeWorkspaceContextMenu: vi.fn<() => void>(),
    calculateFolderSize: vi.fn<ContextMenuProps["calculateFolderSize"]>(),
    copySelection: vi.fn<ContextMenuProps["copySelection"]>(),
    copyText: vi.fn<ContextMenuProps["copyText"]>(),
    openBucketInNewTab: vi.fn<ContextMenuProps["openBucketInNewTab"]>(),
    openCopyDialog: vi.fn<ContextMenuProps["openCopyDialog"]>(),
    openFolderInNewTab: vi.fn<ContextMenuProps["openFolderInNewTab"]>(),
    openMetadataDialog: vi.fn<ContextMenuProps["openMetadataDialog"]>(),
    openCreateObjectDialog: vi.fn<ContextMenuProps["openCreateObjectDialog"]>(),
    openPresignDialog: vi.fn<ContextMenuProps["openPresignDialog"]>(),
    openRenameDialog: vi.fn<ContextMenuProps["openRenameDialog"]>(),
    openTagsDialog: vi.fn<ContextMenuProps["openTagsDialog"]>(),
    previewObject: vi.fn<ContextMenuProps["previewObject"]>(),
    requestDelete: vi.fn<ContextMenuProps["requestDelete"]>(),
    requestDeleteBucket: vi.fn<ContextMenuProps["requestDeleteBucket"]>(),
    requestDownload: vi.fn<ContextMenuProps["requestDownload"]>(),
    runBucketContextMenuAction: vi.fn<ContextMenuProps["runBucketContextMenuAction"]>(),
    runContextMenuAction: vi.fn<ContextMenuProps["runContextMenuAction"]>(),
    chooseBucket: vi.fn<ContextMenuProps["chooseBucket"]>(),
  };
}

export function diagnosticsProps(): DiagnosticsProps {
  return {
    onSetOpen: vi.fn<DiagnosticsProps["onSetOpen"]>(async () => undefined),
    onVerboseLoggingChange: vi.fn<DiagnosticsProps["onVerboseLoggingChange"]>(
      async () => undefined,
    ),
  };
}

export function dialogProps(): DialogProps {
  return {
    importUnavailableMessage: "",
    setDialog: vi.fn<DialogProps["setDialog"]>(),
    saveConnection: vi.fn<DialogProps["saveConnection"]>(),
    confirmDelete: vi.fn<DialogProps["confirmDelete"]>(),
    confirmCreateObject: vi.fn<DialogProps["confirmCreateObject"]>(),
    confirmRename: vi.fn<DialogProps["confirmRename"]>(),
    confirmTags: vi.fn<DialogProps["confirmTags"]>(),
    confirmMetadata: vi.fn<DialogProps["confirmMetadata"]>(),
    confirmPresign: vi.fn<DialogProps["confirmPresign"]>(),
    copyPresignedUrl: vi.fn<DialogProps["copyPresignedUrl"]>(),
    chooseDownloadFileDestination: vi.fn<DialogProps["chooseDownloadFileDestination"]>(),
    chooseDownloadDestination: vi.fn<DialogProps["chooseDownloadDestination"]>(),
    confirmDownload: vi.fn<DialogProps["confirmDownload"]>(),
    confirmUpload: vi.fn<DialogProps["confirmUpload"]>(),
    confirmLoadAll: vi.fn<DialogProps["confirmLoadAll"]>(),
    confirmRowSoftCeiling: vi.fn<DialogProps["confirmRowSoftCeiling"]>(),
    confirmRegionAdoption: vi.fn<DialogProps["confirmRegionAdoption"]>(),
    confirmRemoveConnection: vi.fn<DialogProps["confirmRemoveConnection"]>(),
    confirmDeleteBucket: vi.fn<DialogProps["confirmDeleteBucket"]>(),
    importCandidate: vi.fn<DialogProps["importCandidate"]>(),
    loadImportCandidates: vi.fn<DialogProps["loadImportCandidates"]>(),
    saveManualBucket: vi.fn<DialogProps["saveManualBucket"]>(),
    testConnection: vi.fn<DialogProps["testConnection"]>(),
  };
}
