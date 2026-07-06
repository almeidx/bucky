import { describe, expect, it } from "vitest";
import { buildAppControllerShellActionsInput } from "./appControllerActionInputs.js";
import {
  controllerCoreActions,
  controllerDomainActions,
  controllerSurfaceActions,
} from "./appControllerActionInputsTestHelpers.js";

describe("app controller shell action input builder", () => {
  it("builds the shell action input without replacing action groups", () => {
    const coreActions = controllerCoreActions();
    const domainActions = controllerDomainActions();
    const surfaceActions = controllerSurfaceActions();

    const input = buildAppControllerShellActionsInput(coreActions, domainActions, surfaceActions);

    expect(Object.keys(input).sort()).toEqual([
      "browserActions",
      "bucketActions",
      "chromeActions",
      "clipboardActions",
      "connectionActions",
      "contextMenuActions",
      "objectActions",
      "paletteActions",
      "transferActions",
      "workspaceTopBarActions",
    ]);
    expect(input).toEqual({
      browserActions: coreActions.browserActions,
      bucketActions: domainActions.bucketActions,
      chromeActions: coreActions.chromeActions,
      clipboardActions: domainActions.clipboardActions,
      connectionActions: domainActions.connectionActions,
      contextMenuActions: domainActions.contextMenuActions,
      objectActions: domainActions.objectActions,
      paletteActions: surfaceActions.paletteActions,
      transferActions: domainActions.transferActions,
      workspaceTopBarActions: surfaceActions.workspaceTopBarActions,
    });
  });
});
