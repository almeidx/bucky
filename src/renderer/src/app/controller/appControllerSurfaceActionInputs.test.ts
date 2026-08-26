import { describe, expect, it } from "vitest";
import { openCommandPalette } from "../../state/commandPaletteStore.js";
import { buildSurfaceInteractionEffectsOptions } from "./useAppControllerActions.js";
import { buildSurfaceWorkspaceTopBarActionsOptions } from "./appControllerSurfaceTopBarActionInputs.js";
import { surfaceOptions } from "./appControllerSurfaceActionInputsTestHelpers.js";

const options = surfaceOptions();
const interactionInput = buildSurfaceInteractionEffectsOptions(options);

describe("app controller surface action input builders", () => {
  it("builds interaction-effect shell and navigation inputs without replacing identities", () => {
    expect(Object.keys(interactionInput).sort()).toEqual([
      "api",
      "cleanupActions",
      "commandActions",
      "navigationActions",
      "objectActions",
      "objectSelection",
      "refs",
    ]);
    expect(interactionInput.api).toBe(options.api);
    expect(interactionInput.cleanupActions).toBe(options.cleanupActions);
    expect(interactionInput.objectSelection).toBe(options.browserActions.objectSelection);
    expect(interactionInput.refs).toBe(options.refs);
    expect(Object.keys(interactionInput.navigationActions).sort()).toEqual([
      "chooseBucket",
      "closeActiveTab",
      "jumpPath",
      "navigateHistory",
      "navigateUp",
      "openNewTab",
      "refreshPrefix",
      "selectConnection",
    ]);
    expect(interactionInput.navigationActions.chooseBucket).toBe(
      options.browserActions.sidebarNavigationActions.chooseBucket,
    );
    expect(interactionInput.navigationActions.closeActiveTab).toBe(
      options.browserActions.tabLifecycleActions.closeActiveTab,
    );
    expect(interactionInput.navigationActions.jumpPath).toBe(
      options.browserActions.directJumpActions.jumpPath,
    );
    expect(interactionInput.navigationActions.navigateHistory).toBe(
      options.browserActions.browserNavigationActions.navigateHistory,
    );
    expect(interactionInput.navigationActions.navigateUp).toBe(
      options.browserActions.browserNavigationActions.navigateUp,
    );
    expect(interactionInput.navigationActions.openNewTab).toBe(
      options.browserActions.tabLifecycleActions.openNewTab,
    );
    expect(interactionInput.navigationActions.refreshPrefix).toBe(
      options.browserActions.prefixPageListActions.refreshPrefix,
    );
    expect(interactionInput.navigationActions.selectConnection).toBe(
      options.browserActions.sidebarNavigationActions.selectConnection,
    );
  });

  it("builds interaction-effect command inputs from connection and chrome action groups", () => {
    expect(Object.keys(interactionInput.commandActions).sort()).toEqual([
      "loadImportCandidates",
      "openCommandPalette",
      "openConnectionEditor",
      "openManualBucketDialog",
      "openNewConnectionDialog",
      "refreshBuckets",
      "setDiagnosticsOpen",
      "testConnectionFromEditor",
      "toggleInspector",
      "toggleTransferDrawer",
    ]);
    expect(interactionInput.commandActions.loadImportCandidates).toBe(
      options.connectionActions.importActions.loadImportCandidates,
    );
    expect(interactionInput.commandActions.openCommandPalette).toBe(openCommandPalette);
    expect(interactionInput.commandActions.openConnectionEditor).toBe(
      options.connectionActions.editorActions.openConnectionEditor,
    );
    expect(interactionInput.commandActions.openManualBucketDialog).toBe(
      options.connectionActions.manualBucketActions.openManualBucketDialog,
    );
    expect(interactionInput.commandActions.openNewConnectionDialog).toBe(
      options.connectionActions.commandActions.openNewConnectionDialog,
    );
    expect(interactionInput.commandActions.refreshBuckets).toBe(
      options.connectionActions.commandActions.refreshBuckets,
    );
    expect(interactionInput.commandActions.setDiagnosticsOpen).toBe(
      options.chromeActions.layoutActions.setDiagnosticsOpen,
    );
    expect(interactionInput.commandActions.testConnectionFromEditor).toBe(
      options.connectionActions.editorActions.testConnectionFromEditor,
    );
    expect(interactionInput.commandActions.toggleInspector).toBe(
      options.chromeActions.layoutActions.toggleInspector,
    );
    expect(interactionInput.commandActions.toggleTransferDrawer).toBe(
      options.chromeActions.layoutActions.toggleTransferDrawer,
    );
  });

  it("builds interaction-effect object inputs from domain action groups", () => {
    expect(Object.keys(interactionInput.objectActions).sort()).toEqual([
      "calculateFolderSize",
      "copySelection",
      "openMetadataDialog",
      "openPresignDialog",
      "openRenameDialog",
      "openTagsDialog",
      "previewObject",
      "requestDelete",
      "requestDownload",
      "requestUpload",
    ]);
    expect(interactionInput.objectActions.copySelection).toBe(
      options.clipboardActions.copySelection,
    );
    expect(interactionInput.objectActions.openMetadataDialog).toBe(
      options.browserActions.objectDetailsActions.openMetadataDialog,
    );
    expect(interactionInput.objectActions.openPresignDialog).toBe(
      options.browserActions.objectDetailsActions.openPresignDialog,
    );
    expect(interactionInput.objectActions.openRenameDialog).toBe(
      options.objectActions.openRenameDialog,
    );
    expect(interactionInput.objectActions.openTagsDialog).toBe(
      options.browserActions.objectDetailsActions.openTagsDialog,
    );
    expect(interactionInput.objectActions.previewObject).toBe(
      options.browserActions.objectDetailsActions.previewObject,
    );
    expect(interactionInput.objectActions.requestDelete).toBe(options.objectActions.requestDelete);
    expect(interactionInput.objectActions.requestDownload).toBe(
      options.transferActions.requestDownload,
    );
    expect(interactionInput.objectActions.requestUpload).toBe(
      options.transferActions.requestUpload,
    );
  });

  it("builds workspace top-bar inputs from browser, chrome, and transfer action groups", () => {
    const input = buildSurfaceWorkspaceTopBarActionsOptions(options);

    expect(Object.keys(input).sort()).toEqual([
      "activateTab",
      "cancelLoadAllRows",
      "cancelPageListRequest",
      "closeTab",
      "closeTabFromAuxClick",
      "creatingNewTab",
      "jumpPath",
      "navigateHistory",
      "navigateUp",
      "openCreateObjectDialog",
      "openNewTab",
      "refreshPrefix",
      "requestLoadAll",
      "requestUpload",
      "setDiagnosticsOpen",
      "toggleInspector",
      "toggleTransferDrawer",
      "updateFilterText",
    ]);
    expect(input.activateTab).toBe(options.browserActions.tabLifecycleActions.activateTab);
    expect(input.cancelLoadAllRows).toBe(options.browserActions.loadAllActions.cancelLoadAllRows);
    expect(input.closeTab).toBe(options.browserActions.tabLifecycleActions.closeTab);
    expect(input.closeTabFromAuxClick).toBe(
      options.browserActions.tabLifecycleActions.closeTabFromAuxClick,
    );
    expect(input.creatingNewTab).toBe(false);
    expect(input.jumpPath).toBe(options.browserActions.directJumpActions.jumpPath);
    expect(input.navigateHistory).toBe(
      options.browserActions.browserNavigationActions.navigateHistory,
    );
    expect(input.navigateUp).toBe(options.browserActions.browserNavigationActions.navigateUp);
    expect(input.openCreateObjectDialog).toBe(options.objectActions.openCreateObjectDialog);
    expect(input.openNewTab).toBe(options.browserActions.tabLifecycleActions.openNewTab);
    expect(input.refreshPrefix).toBe(options.browserActions.prefixPageListActions.refreshPrefix);
    expect(input.requestLoadAll).toBe(options.browserActions.loadAllActions.requestLoadAll);
    expect(input.requestUpload).toBe(options.transferActions.requestUpload);
    expect(input.setDiagnosticsOpen).toBe(options.chromeActions.layoutActions.setDiagnosticsOpen);
    expect(input.toggleInspector).toBe(options.chromeActions.layoutActions.toggleInspector);
    expect(input.toggleTransferDrawer).toBe(
      options.chromeActions.layoutActions.toggleTransferDrawer,
    );
    expect(input.updateFilterText).toBe(
      options.browserActions.tableViewStateActions.updateFilterText,
    );
  });
});
