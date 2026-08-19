/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it } from "vitest";
import { runPaletteCommandAction } from "./paletteCommandRunner.js";
import {
  activeConnection,
  activeTab,
  paletteContext,
  selectedRows,
} from "./commandActionRunnersTestHelpers.js";

describe("paletteCommandRunner", () => {
  it("routes palette workspace, connection, and bucket actions through current context", async () => {
    const context = paletteContext();

    await runPaletteCommandAction(context, "refresh");
    await runPaletteCommandAction(context, "new-tab");
    await runPaletteCommandAction(context, "close-tab");
    await runPaletteCommandAction(context, "focus-path");
    await runPaletteCommandAction(context, "new-connection");
    await runPaletteCommandAction(context, "add-manual-bucket");
    await runPaletteCommandAction(context, "edit-active-connection");
    await runPaletteCommandAction(context, "test-active-connection");
    await runPaletteCommandAction(context, "import-connections");
    await runPaletteCommandAction(context, "toggle-inspector");
    await runPaletteCommandAction(context, "toggle-transfers");
    await runPaletteCommandAction(context, "refresh-buckets");
    await runPaletteCommandAction(context, "open-diagnostics");
    await runPaletteCommandAction(context, "close-diagnostics");

    expect(context.refreshPrefix).toHaveBeenCalledWith(activeTab);
    expect(context.openNewTab).toHaveBeenCalledOnce();
    expect(context.closeActiveTab).toHaveBeenCalledOnce();
    expect(context.focusPathInput).toHaveBeenCalledOnce();
    expect(context.openNewConnectionDialog).toHaveBeenCalledOnce();
    expect(context.openManualBucketDialog).toHaveBeenCalledWith("command-palette");
    expect(context.openConnectionEditor).toHaveBeenCalledWith(activeConnection);
    expect(context.openConnectionEditor).toHaveBeenCalledTimes(2);
    expect(context.testConnectionFromEditor).toHaveBeenCalledWith(activeConnection);
    expect(context.loadImportCandidates).toHaveBeenCalledOnce();
    expect(context.toggleInspector).toHaveBeenCalledOnce();
    expect(context.toggleTransferDrawer).toHaveBeenCalledOnce();
    expect(context.refreshBuckets).toHaveBeenCalledWith(activeConnection);
    expect(context.setDiagnosticsOpen).toHaveBeenCalledWith(true);
    expect(context.setDiagnosticsOpen).toHaveBeenCalledWith(false);
  });

  it("routes palette selection and object actions through current context", async () => {
    const context = paletteContext();

    await runPaletteCommandAction(context, "download");
    await runPaletteCommandAction(context, "download-options");
    await runPaletteCommandAction(context, "upload");
    await runPaletteCommandAction(context, "delete-selection");
    await runPaletteCommandAction(context, "rename-selection");
    await runPaletteCommandAction(context, "copy-selection");
    await runPaletteCommandAction(context, "preview-object");
    await runPaletteCommandAction(context, "edit-tags");
    await runPaletteCommandAction(context, "edit-metadata");
    await runPaletteCommandAction(context, "presign-object");
    await runPaletteCommandAction(context, "select-all");
    await runPaletteCommandAction(context, "copy-key");
    await runPaletteCommandAction(context, "copy-uri");

    expect(context.requestDownload).toHaveBeenCalledWith();
    expect(context.requestDownload).toHaveBeenCalledWith(true);
    expect(context.requestUpload).toHaveBeenCalledOnce();
    expect(context.requestDelete).toHaveBeenCalledOnce();
    expect(context.openRenameDialog).toHaveBeenCalledOnce();
    expect(context.openCopySelectionDialog).toHaveBeenCalledWith(selectedRows);
    expect(context.previewObject).toHaveBeenCalledWith("manifest.json");
    expect(context.openTagsDialog).toHaveBeenCalledWith("manifest.json");
    expect(context.openMetadataDialog).toHaveBeenCalledWith("manifest.json");
    expect(context.openPresignDialog).toHaveBeenCalledWith("manifest.json");
    expect(context.selectAllLoaded).toHaveBeenCalledOnce();
    expect(context.copySelection).toHaveBeenCalledWith("key");
    expect(context.copySelection).toHaveBeenCalledWith("uri");
  });

  it("routes dynamic palette action values through current context", async () => {
    const context = paletteContext();

    await runPaletteCommandAction(context, "connection:connection-2");
    await runPaletteCommandAction(context, "bucket:archive");
    await runPaletteCommandAction(context, "jump:logs/2026/");

    expect(context.selectConnection).toHaveBeenCalledWith("connection-2");
    expect(context.chooseBucket).toHaveBeenCalledWith("archive");
    expect(context.jumpPath).toHaveBeenCalledWith("logs/2026/");
  });

  it("guards palette actions that require active state", async () => {
    const context = paletteContext({
      activeConnection: undefined,
      activeTab: { ...activeTab, bucket: undefined },
      importAvailable: false,
      selectedRows: [],
    });

    await runPaletteCommandAction(context, "refresh-buckets");
    await runPaletteCommandAction(context, "edit-active-connection");
    await runPaletteCommandAction(context, "test-active-connection");
    await runPaletteCommandAction(context, "import-connections");
    await runPaletteCommandAction(context, "preview-object");
    await runPaletteCommandAction(context, "edit-tags");
    await runPaletteCommandAction(context, "edit-metadata");
    await runPaletteCommandAction(context, "presign-object");
    await runPaletteCommandAction(context, "copy-key");
    await runPaletteCommandAction(context, "copy-uri");

    expect(context.refreshBuckets).not.toHaveBeenCalled();
    expect(context.openConnectionEditor).not.toHaveBeenCalled();
    expect(context.testConnectionFromEditor).not.toHaveBeenCalled();
    expect(context.loadImportCandidates).not.toHaveBeenCalled();
    expect(context.previewObject).not.toHaveBeenCalled();
    expect(context.openTagsDialog).not.toHaveBeenCalled();
    expect(context.openMetadataDialog).not.toHaveBeenCalled();
    expect(context.openPresignDialog).not.toHaveBeenCalled();
    expect(context.copySelection).not.toHaveBeenCalled();
  });

  it("leaves palette refresh inert without an active tab", async () => {
    const context = paletteContext({ activeTab: undefined });

    await runPaletteCommandAction(context, "refresh");

    expect(context.refreshPrefix).not.toHaveBeenCalled();
  });
});
