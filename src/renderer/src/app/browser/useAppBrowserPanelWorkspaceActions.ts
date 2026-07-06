import {
  type BrowserPanelActions,
  useBrowserPanelActions,
} from "../../components/browser/shell/useBrowserPanelActions.js";
import type { ObjectSelectionController } from "../../components/browser/selection/useObjectSelectionController.js";
import {
  type ObjectTableViewStateActions,
  useObjectTableViewStateActions,
} from "../../components/browser/object-table/useObjectTableViewStateActions.js";
import {
  buildWorkspaceBrowserPanelOptions,
  buildWorkspaceTableViewStateOptions,
} from "./appBrowserWorkspaceActionInputs.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { AppBrowserCoreActions } from "./useAppBrowserCoreActions.js";
import type { AppBrowserWorkspaceState } from "./useAppBrowserWorkspaceState.js";
import type { LoadAllActions } from "../load-all/useLoadAllActions.js";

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
