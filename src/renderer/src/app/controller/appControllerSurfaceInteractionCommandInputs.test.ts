import { describe, expect, it } from "vitest";
import { openCommandPalette } from "../../state/commandPaletteStore.js";
import { buildSurfaceInteractionEffectsOptions } from "./appControllerSurfaceActionInputs.js";
import { surfaceOptions } from "./appControllerSurfaceActionInputsTestHelpers.js";

describe("app controller surface interaction command input builder", () => {
  it("builds interaction-effect command inputs from connection and chrome action groups", () => {
    const options = surfaceOptions();

    const input = buildSurfaceInteractionEffectsOptions(options);

    expect(Object.keys(input.commandActions).sort()).toEqual([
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
    expect(input.commandActions.loadImportCandidates).toBe(
      options.connectionActions.importActions.loadImportCandidates,
    );
    expect(input.commandActions.openCommandPalette).toBe(openCommandPalette);
    expect(input.commandActions.openConnectionEditor).toBe(
      options.connectionActions.editorActions.openConnectionEditor,
    );
    expect(input.commandActions.openManualBucketDialog).toBe(
      options.connectionActions.manualBucketActions.openManualBucketDialog,
    );
    expect(input.commandActions.openNewConnectionDialog).toBe(
      options.connectionActions.commandActions.openNewConnectionDialog,
    );
    expect(input.commandActions.refreshBuckets).toBe(
      options.connectionActions.commandActions.refreshBuckets,
    );
    expect(input.commandActions.setDiagnosticsOpen).toBe(
      options.chromeActions.layoutActions.setDiagnosticsOpen,
    );
    expect(input.commandActions.testConnectionFromEditor).toBe(
      options.connectionActions.editorActions.testConnectionFromEditor,
    );
    expect(input.commandActions.toggleInspector).toBe(
      options.chromeActions.layoutActions.toggleInspector,
    );
    expect(input.commandActions.toggleTransferDrawer).toBe(
      options.chromeActions.layoutActions.toggleTransferDrawer,
    );
  });
});
