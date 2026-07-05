import type { AppBrowserActions, AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import { useAppBrowserCoreActions } from "./useAppBrowserCoreActions.js";
import { useAppBrowserWorkspaceActions } from "./useAppBrowserWorkspaceActions.js";

export type { AppBrowserActions, AppBrowserActionsOptions } from "./appBrowserActionTypes.js";

export function useAppBrowserActions(options: AppBrowserActionsOptions): AppBrowserActions {
  const coreActions = useAppBrowserCoreActions(options);
  const workspaceActions = useAppBrowserWorkspaceActions(options, coreActions);
  const {
    browserNavigationActions,
    directJumpActions,
    objectDetailsActions,
    prefixPageListActions,
    regionAdoptionActions,
    tabLifecycleActions,
    viewStateActions,
  } = coreActions;
  const {
    browserPanelActions,
    loadAllActions,
    objectSelection,
    sidebarNavigationActions,
    tableViewStateActions,
  } = workspaceActions;

  return {
    browserNavigationActions,
    browserPanelActions,
    directJumpActions,
    loadAllActions,
    objectDetailsActions,
    objectSelection,
    prefixPageListActions,
    regionAdoptionActions,
    sidebarNavigationActions,
    tabLifecycleActions,
    tableViewStateActions,
    viewStateActions,
  };
}
