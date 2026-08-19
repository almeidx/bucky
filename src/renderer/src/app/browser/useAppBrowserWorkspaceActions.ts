import { type ObjectTableViewStateActions } from "../../components/browser/object-table/useObjectTableViewStateActions.js";
import {
  type ObjectSelectionController,
  useObjectSelectionController,
} from "../../components/browser/selection/useObjectSelectionController.js";
import { type BrowserPanelActions } from "../../components/browser/shell/useBrowserPanelActions.js";
import {
  type SidebarNavigationActions,
  useSidebarNavigationActions,
} from "../../components/chrome/useSidebarNavigationActions.js";
import { type LoadAllActions, useLoadAllActions } from "../load-all/useLoadAllActions.js";
import { type AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import {
  buildWorkspaceLoadAllOptions,
  buildWorkspaceObjectSelectionOptions,
  buildWorkspaceSidebarNavigationOptions,
} from "./appBrowserWorkspaceActionInputs.js";
import { type AppBrowserCoreActions } from "./useAppBrowserCoreActions.js";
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

export function useAppBrowserLoadAllWorkspaceActions(
  options: AppBrowserActionsOptions,
  coreActions: AppBrowserCoreActions,
  { activeTab, dialog, page }: Pick<AppBrowserWorkspaceState, "activeTab" | "dialog" | "page">,
): LoadAllActions {
  return useLoadAllActions(
    buildWorkspaceLoadAllOptions(options, coreActions, dialog, page, activeTab),
  );
}

export function useAppBrowserSelectionWorkspaceActions(
  options: AppBrowserActionsOptions,
  coreActions: AppBrowserCoreActions,
  {
    activeTab,
    page,
    visibleRows,
  }: Pick<AppBrowserWorkspaceState, "activeTab" | "page" | "visibleRows">,
): ObjectSelectionController {
  return useObjectSelectionController(
    buildWorkspaceObjectSelectionOptions(options, coreActions, activeTab, page.rows, visibleRows),
  );
}

export function useAppBrowserSidebarWorkspaceActions(
  options: AppBrowserActionsOptions,
  coreActions: AppBrowserCoreActions,
  { activeTab }: Pick<AppBrowserWorkspaceState, "activeTab">,
): SidebarNavigationActions {
  return useSidebarNavigationActions(
    buildWorkspaceSidebarNavigationOptions(options, coreActions, activeTab),
  );
}
