import type { WorkspaceTopBarActionsOptions } from "../../components/chrome/useWorkspaceTopBarActions.js";
import type { AppControllerSurfaceActionsOptions } from "./appControllerSurfaceActionTypes.js";

export function buildSurfaceWorkspaceTopBarActionsOptions({
  browserActions,
  chromeActions,
  objectActions,
  transferActions,
}: AppControllerSurfaceActionsOptions): WorkspaceTopBarActionsOptions {
  const {
    browserNavigationActions: { navigateHistory, navigateUp },
    directJumpActions: { jumpPath },
    loadAllActions: { cancelLoadAllRows, requestLoadAll },
    prefixPageListActions: { cancelPageListRequest, refreshPrefix },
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
  const { openCreateObjectDialog } = objectActions;

  return {
    activateTab,
    cancelLoadAllRows,
    cancelPageListRequest,
    closeTab,
    closeTabFromAuxClick,
    creatingNewTab,
    jumpPath,
    navigateHistory,
    navigateUp,
    openNewTab,
    openCreateObjectDialog,
    refreshPrefix,
    requestLoadAll,
    requestUpload,
    setDiagnosticsOpen,
    toggleInspector,
    toggleTransferDrawer,
    updateFilterText,
  };
}
