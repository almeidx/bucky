import type { ObjectTableViewStateActions } from "../../components/browser/object-table/useObjectTableViewStateActions.js";
import {
  type ObjectSelectionController,
  useObjectSelectionController,
} from "../../components/browser/selection/useObjectSelectionController.js";
import type { BrowserPanelActions } from "../../components/browser/shell/useBrowserPanelActions.js";
import {
  type SidebarNavigationActions,
  useSidebarNavigationActions,
} from "../../components/chrome/useSidebarNavigationActions.js";
import { type LoadAllActions, useLoadAllActions } from "../load-all/useLoadAllActions.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import {
  buildWorkspaceLoadAllOptions,
  buildWorkspaceObjectSelectionOptions,
  buildWorkspaceSidebarNavigationOptions,
} from "./appBrowserWorkspaceActionInputs.js";
import type { AppBrowserCoreActions } from "./useAppBrowserCoreActions.js";
import { useAppBrowserPanelWorkspaceActions } from "./useAppBrowserPanelWorkspaceActions.js";
import {
  type AppBrowserWorkspaceState,
  useAppBrowserWorkspaceState,
} from "./useAppBrowserWorkspaceState.js";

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
    { loadAllActions, objectSelection },
  );
  const sidebarNavigationActions = useAppBrowserSidebarWorkspaceActions(options, coreActions);

  return {
    browserPanelActions,
    loadAllActions,
    objectSelection,
    sidebarNavigationActions,
    tableViewStateActions,
  };
}

function useAppBrowserLoadAllWorkspaceActions(
  options: AppBrowserActionsOptions,
  coreActions: AppBrowserCoreActions,
  { page }: Pick<AppBrowserWorkspaceState, "page">,
): LoadAllActions {
  return useLoadAllActions(buildWorkspaceLoadAllOptions(options, coreActions, page));
}

function useAppBrowserSelectionWorkspaceActions(
  options: AppBrowserActionsOptions,
  coreActions: AppBrowserCoreActions,
  { page, visibleRows }: Pick<AppBrowserWorkspaceState, "page" | "visibleRows">,
): ObjectSelectionController {
  return useObjectSelectionController(
    buildWorkspaceObjectSelectionOptions(options, coreActions, page.rows, visibleRows),
  );
}

function useAppBrowserSidebarWorkspaceActions(
  options: AppBrowserActionsOptions,
  coreActions: AppBrowserCoreActions,
): SidebarNavigationActions {
  return useSidebarNavigationActions(buildWorkspaceSidebarNavigationOptions(options, coreActions));
}
