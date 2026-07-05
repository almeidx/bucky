import type {
  AppControllerShellActions,
  AppControllerShellActionsInput,
} from "./appControllerShellActionTypes.js";

export function buildShellWorkspaceActions({
  browserActions,
  chromeActions,
  objectActions,
  transferActions,
  workspaceTopBarActions,
}: AppControllerShellActionsInput): AppControllerShellActions["workspace"] {
  return {
    browser: browserActions.browserPanelActions,
    inspector: objectActions.inspectorPanelActions,
    topBar: workspaceTopBarActions,
    transferActivity: transferActions.activityActions,
    toggleTransferDrawer: chromeActions.layoutActions.toggleTransferDrawer,
  };
}
