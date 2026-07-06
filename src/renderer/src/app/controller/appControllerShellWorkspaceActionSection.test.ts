import { describe, expect, it } from "vitest";
import { buildShellWorkspaceActions } from "./appControllerShellWorkspaceActionSection.js";
import { createShellActionsInputHarness } from "./appControllerShellActionsTestHelpers.js";

describe("appControllerShellWorkspaceActionSection", () => {
  it("maps workspace action props from their owning action groups", () => {
    const { input, refs } = createShellActionsInputHarness();

    const actions = buildShellWorkspaceActions(input);

    expect(actions.browser).toBe(refs.browserPanelActions);
    expect(actions.inspector).toBe(refs.inspectorPanelActions);
    expect(actions.topBar).toBe(refs.workspaceTopBarActions);
    expect(actions.transferActivity).toBe(refs.transferActivityActions);
    expect(actions.toggleTransferDrawer).toBe(refs.toggleTransferDrawer);
  });
});
