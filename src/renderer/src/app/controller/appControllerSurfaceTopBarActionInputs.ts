import type { WorkspaceTopBarActionsOptions } from "../../components/chrome/useWorkspaceTopBarActions.js";
import type { AppControllerSurfaceActionsOptions } from "./appControllerSurfaceActionTypes.js";

export function buildSurfaceWorkspaceTopBarActionsOptions({
  browserActions,
  chromeActions,
  transferActions,
}: AppControllerSurfaceActionsOptions): WorkspaceTopBarActionsOptions {
  const {
    browserNavigationActions: { navigateHistory, navigateUp },
    directJumpActions: { jumpPath },
    loadAllActions: { requestLoadAll },
    prefixPageListActions: { refreshPrefix },
    tabLifecycleActions: {
      activateTab,
      closeTab,
      closeTabFromAuxClick,
      creatingNewTab,
      openNewTab,
    },
    tableViewStateActions: { updateFilterText },
  } = browserActions;
  const {
    layoutActions: { setDiagnosticsOpen, toggleInspector, toggleTransferDrawer },
  } = chromeActions;
  const { requestUpload } = transferActions;

  return {
    activateTab,
    closeTab,
    closeTabFromAuxClick,
    creatingNewTab,
    jumpPath,
    navigateHistory,
    navigateUp,
    openNewTab,
    refreshPrefix,
    requestLoadAll,
    requestUpload,
    setDiagnosticsOpen,
    toggleInspector,
    toggleTransferDrawer,
    updateFilterText,
  };
}
