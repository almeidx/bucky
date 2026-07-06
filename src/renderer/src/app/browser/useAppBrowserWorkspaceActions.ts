import type { BrowserPanelActions } from "../../components/browser/shell/useBrowserPanelActions.js";
import type { ObjectSelectionController } from "../../components/browser/selection/useObjectSelectionController.js";
import type { ObjectTableViewStateActions } from "../../components/browser/object-table/useObjectTableViewStateActions.js";
import type { SidebarNavigationActions } from "../../components/chrome/useSidebarNavigationActions.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import { useAppBrowserLoadAllWorkspaceActions } from "./useAppBrowserLoadAllWorkspaceActions.js";
import { useAppBrowserPanelWorkspaceActions } from "./useAppBrowserPanelWorkspaceActions.js";
import { useAppBrowserSelectionWorkspaceActions } from "./useAppBrowserSelectionWorkspaceActions.js";
import { useAppBrowserSidebarWorkspaceActions } from "./useAppBrowserSidebarWorkspaceActions.js";
import { useAppBrowserWorkspaceState } from "./useAppBrowserWorkspaceState.js";
import type { AppBrowserCoreActions } from "./useAppBrowserCoreActions.js";
import type { LoadAllActions } from "../load-all/useLoadAllActions.js";

export interface AppBrowserWorkspaceActions {
  browserPanelActions: BrowserPanelActions;
  loadAllActions: LoadAllActions;
  objectSelection: ObjectSelectionController;
  sidebarNavigationActions: SidebarNavigationActions;
  tableViewStateActions: ObjectTableViewStateActions;
}

export function useAppBrowserWorkspaceActions(
  options: AppBrowserActionsOptions,
  coreActions: AppBrowserCoreActions,
): AppBrowserWorkspaceActions {
  const workspaceState = useAppBrowserWorkspaceState();
  const objectSelection = useAppBrowserSelectionWorkspaceActions(
    options,
    coreActions,
    workspaceState,
  );
  const loadAllActions = useAppBrowserLoadAllWorkspaceActions(options, coreActions, workspaceState);
  const { browserPanelActions, tableViewStateActions } = useAppBrowserPanelWorkspaceActions(
    options,
    coreActions,
    workspaceState,
    {
      loadAllActions,
      objectSelection,
    },
  );
  const sidebarNavigationActions = useAppBrowserSidebarWorkspaceActions(
    options,
    coreActions,
    workspaceState,
  );

  return {
    browserPanelActions,
    loadAllActions,
    objectSelection,
    sidebarNavigationActions,
    tableViewStateActions,
  };
}
