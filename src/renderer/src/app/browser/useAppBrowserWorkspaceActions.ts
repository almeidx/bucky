import { useState } from "react";
import type { ObjectTableViewStateActions } from "../../components/browser/object-table/objectTableViewStateActions.js";
import {
  type ObjectSelectionController,
  createObjectSelectionController,
} from "../../components/browser/selection/objectSelectionController.js";
import {
  createObjectSelectionMutationCoordinator,
  type ObjectSelectionMutationCoordinator,
} from "../../components/browser/selection/objectSelectionMutationCoordinator.js";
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
  const [selectionMutationCoordinator] = useState<ObjectSelectionMutationCoordinator>(
    createObjectSelectionMutationCoordinator,
  );
  const objectSelection = buildSelectionWorkspaceActions(
    options,
    coreActions,
    selectionMutationCoordinator,
  );
  const loadAllActions = useLoadAllActions(buildWorkspaceLoadAllOptions(options, coreActions));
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

function buildSelectionWorkspaceActions(
  options: AppBrowserActionsOptions,
  coreActions: AppBrowserCoreActions,
  mutationCoordinator: ObjectSelectionMutationCoordinator,
): ObjectSelectionController {
  return createObjectSelectionController({
    ...buildWorkspaceObjectSelectionOptions(options, coreActions),
    mutationCoordinator,
  });
}

function useAppBrowserSidebarWorkspaceActions(
  options: AppBrowserActionsOptions,
  coreActions: AppBrowserCoreActions,
): SidebarNavigationActions {
  return useSidebarNavigationActions(buildWorkspaceSidebarNavigationOptions(options, coreActions));
}
