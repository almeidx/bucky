import { describe, expect, it } from "vitest";
import { closeCommandPalette, setCommandPaletteQuery } from "../../state/commandPaletteStore.js";
import { closeBucketContextMenu, closeContextMenu } from "../../state/contextMenuStore.js";
import { setDialog } from "../../state/dialogStore.js";
import { dismissWarning } from "../../state/transferActivityStore.js";
import { buildAppControllerShellActions } from "./appControllerShellActions.js";
import { buildShellContextMenuActions } from "./appControllerShellContextMenuActionSection.js";
import { buildShellDialogActions } from "./appControllerShellDialogActionSection.js";
import {
  buildShellDiagnosticsActions,
  buildShellPaletteActions,
  buildShellPreviewActions,
  buildShellUploadHandlers,
} from "./appControllerShellOverlayActionSections.js";
import { buildShellWorkspaceActions } from "./appControllerShellWorkspaceActionSection.js";
import { createShellActionsInputHarness } from "./appControllerShellActionsTestHelpers.js";

const { input, refs } = createShellActionsInputHarness();

describe("appControllerShellActions", () => {
  it("composes shell action sections with shared store-backed actions", () => {
    const actions = buildAppControllerShellActions(input);

    expect(actions.contextMenus.runContextMenuAction).toBe(refs.runContextMenuAction);
    expect(actions.dialogs.confirmLoadAll).toBe(refs.confirmLoadAll);
    expect(actions.diagnostics.onSetOpen).toBe(refs.setDiagnosticsOpen);
    expect(actions.palette.onAction).toBe(refs.runPaletteAction);
    expect(actions.preview.onClose).toBe(refs.closePreviewOverlay);
    expect(actions.sidebar).toBe(refs.sidebarActions);
    expect(actions.uploadHandlers.onDrop).toBe(refs.handleUploadDrop);
    expect(actions.workspace.browser).toBe(refs.browserPanelActions);
    expect(actions.setDialog).toBe(setDialog);
    expect(actions.warnings.onDismiss).toBe(dismissWarning);
  });

  it("maps context menu action props from their owning action groups", () => {
    const actions = buildShellContextMenuActions(input);

    expect(actions.closeBucketContextMenu).toBe(closeBucketContextMenu);
    expect(actions.closeContextMenu).toBe(closeContextMenu);
    expect(actions.calculateFolderSize).toBe(refs.calculateFolderSize);
    expect(actions.copySelection).toBe(refs.copySelection);
    expect(actions.copyText).toBe(refs.copyText);
    expect(actions.openBucketInNewTab).toBe(refs.openBucketInNewTab);
    expect(actions.openFolderInNewTab).toBe(refs.openFolderInNewTab);
    expect(actions.openMetadataDialog).toBe(refs.openMetadataDialog);
    expect(actions.openPresignDialog).toBe(refs.openPresignDialog);
    expect(actions.openRenameDialog).toBe(refs.openRenameDialog);
    expect(actions.openTagsDialog).toBe(refs.openTagsDialog);
    expect(actions.previewObject).toBe(refs.previewObject);
    expect(actions.requestDelete).toBe(refs.requestDelete);
    expect(actions.requestDeleteBucket).toBe(refs.requestDeleteBucket);
    expect(actions.requestDownload).toBe(refs.requestDownload);
    expect(actions.runBucketContextMenuAction).toBe(refs.runBucketContextMenuAction);
    expect(actions.runContextMenuAction).toBe(refs.runContextMenuAction);
    expect(actions.chooseBucket).toBe(refs.chooseBucket);
  });

  it("maps dialog action props from their owning action groups", () => {
    const actions = buildShellDialogActions(input);

    expect(actions.saveConnection).toBe(refs.saveConnection);
    expect(actions.confirmDelete).toBe(refs.confirmDelete);
    expect(actions.confirmRename).toBe(refs.confirmRename);
    expect(actions.confirmTags).toBe(refs.confirmTags);
    expect(actions.confirmMetadata).toBe(refs.confirmMetadata);
    expect(actions.confirmPresign).toBe(refs.confirmPresign);
    expect(actions.copyText).toBe(refs.copyText);
    expect(actions.chooseDownloadFileDestination).toBe(refs.chooseDownloadFileDestination);
    expect(actions.chooseDownloadDestination).toBe(refs.chooseDownloadDestination);
    expect(actions.confirmDownload).toBe(refs.confirmDownload);
    expect(actions.confirmUpload).toBe(refs.confirmUpload);
    expect(actions.confirmLoadAll).toBe(refs.confirmLoadAll);
    expect(actions.confirmRowSoftCeiling).toBe(refs.confirmRowSoftCeiling);
    expect(actions.confirmRegionAdoption).toBe(refs.confirmRegionAdoption);
    expect(actions.confirmRemoveConnection).toBe(refs.confirmRemoveConnection);
    expect(actions.confirmDeleteBucket).toBe(refs.confirmDeleteBucket);
    expect(actions.importCandidate).toBe(refs.importCandidate);
    expect(actions.loadImportCandidates).toBe(refs.loadImportCandidates);
    expect(actions.saveManualBucket).toBe(refs.saveManualBucket);
    expect(actions.testConnection).toBe(refs.testConnectionFromEditor);
  });

  it("maps workspace action props from their owning action groups", () => {
    const actions = buildShellWorkspaceActions(input);

    expect(actions.browser).toBe(refs.browserPanelActions);
    expect(actions.inspector).toBe(refs.inspectorPanelActions);
    expect(actions.topBar).toBe(refs.workspaceTopBarActions);
    expect(actions.transferActivity).toBe(refs.transferActivityActions);
    expect(actions.toggleTransferDrawer).toBe(refs.toggleTransferDrawer);
  });

  it("maps diagnostics actions", () => {
    const actions = buildShellDiagnosticsActions(input);

    expect(actions.onSetOpen).toBe(refs.setDiagnosticsOpen);
    expect(actions.onVerboseLoggingChange).toBe(refs.setVerboseLogging);
  });

  it("maps palette actions", () => {
    const actions = buildShellPaletteActions(input);

    expect(actions.setQuery).toBe(setCommandPaletteQuery);
    expect(actions.onClose).toBe(closeCommandPalette);
    expect(actions.onAction).toBe(refs.runPaletteAction);
  });

  it("maps preview actions", () => {
    const actions = buildShellPreviewActions(input);

    expect(actions.onCancel).toBe(refs.cancelPreview);
    expect(actions.onClose).toBe(refs.closePreviewOverlay);
    expect(actions.requestDownload).toBe(refs.requestDownload);
  });

  it("maps upload handlers", () => {
    const actions = buildShellUploadHandlers(input);

    expect(actions.onDragLeave).toBe(refs.handleUploadDragLeave);
    expect(actions.onDragOver).toBe(refs.handleUploadDragOver);
    expect(actions.onDrop).toBe(refs.handleUploadDrop);
  });
});
