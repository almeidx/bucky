import {
  type BrowserPanelActions,
  useBrowserPanelActions,
} from "../components/browser/useBrowserPanelActions.js";
import type { ObjectSelectionController } from "../components/browser/useObjectSelectionController.js";
import {
  type ObjectTableViewStateActions,
  useObjectTableViewStateActions,
} from "../components/browser/useObjectTableViewStateActions.js";
import {
  buildWorkspaceBrowserPanelOptions,
  buildWorkspaceTableViewStateOptions,
} from "./appBrowserWorkspaceActionInputs.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { AppBrowserCoreActions } from "./useAppBrowserCoreActions.js";
import type { AppBrowserWorkspaceState } from "./useAppBrowserWorkspaceState.js";
import type { LoadAllActions } from "./useLoadAllActions.js";

export interface AppBrowserPanelWorkspaceActionDependencies {
  loadAllActions: LoadAllActions;
  objectSelection: ObjectSelectionController;
}

export interface AppBrowserPanelWorkspaceActions {
  browserPanelActions: BrowserPanelActions;
  tableViewStateActions: ObjectTableViewStateActions;
}

export function useAppBrowserPanelWorkspaceActions(
  options: AppBrowserActionsOptions,
  coreActions: AppBrowserCoreActions,
  { activeTab }: Pick<AppBrowserWorkspaceState, "activeTab">,
  { loadAllActions, objectSelection }: AppBrowserPanelWorkspaceActionDependencies,
): AppBrowserPanelWorkspaceActions {
  const tableViewStateActions = useObjectTableViewStateActions(
    buildWorkspaceTableViewStateOptions(loadAllActions, coreActions),
  );
  const browserPanelActions = useBrowserPanelActions(
    buildWorkspaceBrowserPanelOptions(
      options,
      coreActions,
      loadAllActions,
      objectSelection,
      tableViewStateActions,
      activeTab,
    ),
  );

  return { browserPanelActions, tableViewStateActions };
}
