import { vi } from "vitest";

function mockAction(): () => void {
  return vi.fn<() => void>();
}

function mockAsyncAction(): () => Promise<void> {
  return vi.fn<() => Promise<void>>(async () => undefined);
}

export function createShellActionRefs() {
  return {
    browserPanelActions: { marker: "browser-panel-actions" },
    calculateFolderSize: mockAction(),
    cancelPreview: mockAction(),
    chooseBucket: mockAction(),
    chooseDownloadDestination: mockAction(),
    chooseDownloadFileDestination: mockAction(),
    closePreviewOverlay: mockAction(),
    confirmDelete: mockAction(),
    confirmDeleteBucket: mockAction(),
    confirmDownload: mockAction(),
    confirmLoadAll: mockAction(),
    confirmMetadata: mockAction(),
    confirmPresign: mockAction(),
    confirmRegionAdoption: mockAction(),
    confirmRemoveConnection: mockAction(),
    confirmRename: mockAction(),
    confirmRowSoftCeiling: mockAction(),
    confirmTags: mockAction(),
    confirmUpload: mockAction(),
    copySelection: mockAction(),
    copyText: mockAction(),
    handleUploadDragLeave: mockAction(),
    handleUploadDragOver: mockAction(),
    handleUploadDrop: mockAction(),
    importCandidate: mockAction(),
    inspectorPanelActions: { marker: "inspector-panel-actions" },
    loadImportCandidates: mockAction(),
    openBucketInNewTab: mockAction(),
    openFolderInNewTab: mockAction(),
    openMetadataDialog: mockAction(),
    openPresignDialog: mockAction(),
    openRenameDialog: mockAction(),
    openTagsDialog: mockAction(),
    previewObject: mockAction(),
    requestDelete: mockAction(),
    requestDeleteBucket: mockAction(),
    requestDownload: mockAction(),
    runBucketContextMenuAction: mockAction(),
    runContextMenuAction: mockAction(),
    runPaletteAction: mockAsyncAction(),
    saveConnection: mockAction(),
    saveManualBucket: mockAction(),
    setDiagnosticsOpen: mockAction(),
    setVerboseLogging: mockAction(),
    sidebarActions: { marker: "sidebar-actions" },
    testConnectionFromEditor: mockAction(),
    toggleTransferDrawer: mockAction(),
    transferActivityActions: { marker: "transfer-activity-actions" },
    workspaceTopBarActions: { marker: "workspace-top-bar-actions" },
  };
}

export type ShellActionRefs = ReturnType<typeof createShellActionRefs>;
