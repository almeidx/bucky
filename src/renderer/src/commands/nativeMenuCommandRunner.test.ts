/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it } from "vitest";
import { runNativeMenuCommand } from "./nativeMenuCommandRunner.js";
import {
  activeConnection,
  activeTab,
  nativeContext,
  selectedRows,
} from "./commandActionRunnersTestHelpers.js";

describe("nativeMenuCommandRunner", () => {
  it("routes native menu connection and tab commands through current context", async () => {
    const context = nativeContext();

    await runNativeMenuCommand(context, "command-palette");
    await runNativeMenuCommand(context, "new-connection");
    await runNativeMenuCommand(context, "edit-connection");
    await runNativeMenuCommand(context, "import-connections");
    await runNativeMenuCommand(context, "new-tab");
    await runNativeMenuCommand(context, "close-tab");

    expect(context.openCommandPalette).toHaveBeenCalledOnce();
    expect(context.openNewConnectionDialog).toHaveBeenCalledOnce();
    expect(context.openConnectionEditor).toHaveBeenCalledWith(activeConnection);
    expect(context.loadImportCandidates).toHaveBeenCalledOnce();
    expect(context.openNewTab).toHaveBeenCalledOnce();
    expect(context.closeActiveTab).toHaveBeenCalledOnce();
  });

  it("routes native menu object, panel, and navigation commands through current context", async () => {
    const context = nativeContext();

    await runNativeMenuCommand(context, "download");
    await runNativeMenuCommand(context, "upload");
    await runNativeMenuCommand(context, "copy-key");
    await runNativeMenuCommand(context, "copy-uri");
    await runNativeMenuCommand(context, "rename-selection");
    await runNativeMenuCommand(context, "delete-selection");
    await runNativeMenuCommand(context, "select-all");
    await runNativeMenuCommand(context, "toggle-inspector");
    await runNativeMenuCommand(context, "toggle-transfers");
    await runNativeMenuCommand(context, "toggle-diagnostics");
    await runNativeMenuCommand(context, "back");
    await runNativeMenuCommand(context, "forward");
    await runNativeMenuCommand(context, "up");
    await runNativeMenuCommand(context, "focus-path");
    await runNativeMenuCommand(context, "refresh");

    expect(context.requestDownload).toHaveBeenCalledOnce();
    expect(context.requestUpload).toHaveBeenCalledOnce();
    expect(context.copySelection).toHaveBeenCalledWith("key", selectedRows);
    expect(context.copySelection).toHaveBeenCalledWith("uri", selectedRows);
    expect(context.openSingleObjectRename).toHaveBeenCalledOnce();
    expect(context.requestDelete).toHaveBeenCalledOnce();
    expect(context.selectAllLoaded).toHaveBeenCalledOnce();
    expect(context.toggleInspector).toHaveBeenCalledOnce();
    expect(context.toggleTransferDrawer).toHaveBeenCalledOnce();
    expect(context.setDiagnosticsOpen).toHaveBeenCalledWith(false);
    expect(context.navigateHistory).toHaveBeenCalledWith("back");
    expect(context.navigateHistory).toHaveBeenCalledWith("forward");
    expect(context.navigateUp).toHaveBeenCalledOnce();
    expect(context.focusPathInput).toHaveBeenCalledOnce();
    expect(context.refreshPrefix).toHaveBeenCalledWith(activeTab);
  });

  it("leaves unavailable native menu commands inert", async () => {
    const context = nativeContext({
      activeConnection: undefined,
      activeTab: undefined,
      diagnosticsOpen: undefined,
      importAvailable: false,
    });

    await runNativeMenuCommand(context, "edit-connection");
    await runNativeMenuCommand(context, "import-connections");
    await runNativeMenuCommand(context, "toggle-diagnostics");
    await runNativeMenuCommand(context, "refresh");

    expect(context.openConnectionEditor).not.toHaveBeenCalled();
    expect(context.loadImportCandidates).not.toHaveBeenCalled();
    expect(context.setDiagnosticsOpen).not.toHaveBeenCalled();
    expect(context.refreshPrefix).not.toHaveBeenCalled();
  });

  it("opens diagnostics when the native diagnostics panel is closed", async () => {
    const context = nativeContext({ diagnosticsOpen: false });

    await runNativeMenuCommand(context, "toggle-diagnostics");

    expect(context.setDiagnosticsOpen).toHaveBeenCalledWith(true);
  });

  it("leaves workspace commands inert while a transient surface is open", async () => {
    const context = nativeContext({ transientSurfaceOpen: true });

    await runNativeMenuCommand(context, "command-palette");
    await runNativeMenuCommand(context, "close-tab");
    await runNativeMenuCommand(context, "refresh");
    await runNativeMenuCommand(context, "toggle-inspector");

    expect(context.openCommandPalette).not.toHaveBeenCalled();
    expect(context.closeActiveTab).not.toHaveBeenCalled();
    expect(context.refreshPrefix).not.toHaveBeenCalled();
    expect(context.toggleInspector).not.toHaveBeenCalled();
  });
});
