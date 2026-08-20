import {
  type BrowserPanelActions,
  useBrowserPanelActions,
} from "../../components/browser/shell/useBrowserPanelActions.js";
import type { ObjectSelectionController } from "../../components/browser/selection/objectSelectionController.js";
import {
  type ObjectTableViewStateActions,
  createObjectTableViewStateActions,
} from "../../components/browser/object-table/objectTableViewStateActions.js";
import {
  buildWorkspaceBrowserPanelOptions,
  buildWorkspaceTableViewStateOptions,
} from "./appBrowserWorkspaceActionInputs.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { AppBrowserCoreActions } from "./useAppBrowserCoreActions.js";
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
  { loadAllActions, objectSelection }: AppBrowserPanelWorkspaceActionDependencies,
): AppBrowserPanelWorkspaceActions {
  const tableViewStateActions = createObjectTableViewStateActions(
    buildWorkspaceTableViewStateOptions(loadAllActions, coreActions),
  );
  const browserPanelActions = useBrowserPanelActions(
    buildWorkspaceBrowserPanelOptions(
      options,
      coreActions,
      loadAllActions,
      objectSelection,
      tableViewStateActions,
    ),
  );

  return { browserPanelActions, tableViewStateActions };
}
