import { describe, expect, it } from "vitest";
import { buildSurfaceWorkspaceTopBarActionsOptions } from "./appControllerSurfaceActionInputs.js";
import { surfaceOptions } from "./appControllerSurfaceActionInputsTestHelpers.js";

describe("app controller surface top-bar action input builder", () => {
  it("builds workspace top-bar inputs from browser, chrome, and transfer action groups", () => {
    const options = surfaceOptions();

    const input = buildSurfaceWorkspaceTopBarActionsOptions(options);

    expect(Object.keys(input).sort()).toEqual([
      "activateTab",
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
