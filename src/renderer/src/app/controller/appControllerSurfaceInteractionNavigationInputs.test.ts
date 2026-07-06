import { describe, expect, it } from "vitest";
import { buildSurfaceInteractionEffectsOptions } from "./appControllerSurfaceActionInputs.js";
import { surfaceOptions } from "./appControllerSurfaceActionInputsTestHelpers.js";

describe("app controller surface interaction navigation input builder", () => {
  it("builds interaction-effect shell and navigation inputs without replacing identities", () => {
    const options = surfaceOptions();

    const input = buildSurfaceInteractionEffectsOptions(options);

    expect(Object.keys(input).sort()).toEqual([
      "api",
      "cleanupActions",
      "commandActions",
      "navigationActions",
      "objectActions",
      "objectSelection",
      "previewActions",
      "refs",
    ]);
    expect(input.api).toBe(options.api);
    expect(input.cleanupActions).toBe(options.cleanupActions);
    expect(input.objectSelection).toBe(options.browserActions.objectSelection);
    expect(input.refs).toBe(options.refs);
    expect(Object.keys(input.navigationActions).sort()).toEqual([
      "chooseBucket",
      "closeActiveTab",
      "jumpPath",
      "navigateHistory",
      "navigateUp",
      "openNewTab",
      "refreshPrefix",
      "selectConnection",
    ]);
    expect(input.navigationActions.chooseBucket).toBe(
      options.browserActions.sidebarNavigationActions.chooseBucket,
    );
    expect(input.navigationActions.closeActiveTab).toBe(
      options.browserActions.tabLifecycleActions.closeActiveTab,
    );
    expect(input.navigationActions.jumpPath).toBe(
      options.browserActions.directJumpActions.jumpPath,
    );
    expect(input.navigationActions.navigateHistory).toBe(
      options.browserActions.browserNavigationActions.navigateHistory,
    );
    expect(input.navigationActions.navigateUp).toBe(
      options.browserActions.browserNavigationActions.navigateUp,
    );
    expect(input.navigationActions.openNewTab).toBe(
      options.browserActions.tabLifecycleActions.openNewTab,
    );
    expect(input.navigationActions.refreshPrefix).toBe(
      options.browserActions.prefixPageListActions.refreshPrefix,
    );
    expect(input.navigationActions.selectConnection).toBe(
      options.browserActions.sidebarNavigationActions.selectConnection,
    );
  });
});
