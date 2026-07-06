import {
  type ObjectSelectionController,
  useObjectSelectionController,
} from "../../components/browser/selection/useObjectSelectionController.js";
import { buildWorkspaceObjectSelectionOptions } from "./appBrowserWorkspaceActionInputs.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { AppBrowserCoreActions } from "./useAppBrowserCoreActions.js";
import type { AppBrowserWorkspaceState } from "./useAppBrowserWorkspaceState.js";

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
