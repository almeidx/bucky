import {
  type SidebarNavigationActions,
  useSidebarNavigationActions,
} from "../../components/chrome/useSidebarNavigationActions.js";
import { buildWorkspaceSidebarNavigationOptions } from "./appBrowserWorkspaceActionInputs.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { AppBrowserCoreActions } from "./useAppBrowserCoreActions.js";
import type { AppBrowserWorkspaceState } from "./useAppBrowserWorkspaceState.js";

export function useAppBrowserSidebarWorkspaceActions(
  options: AppBrowserActionsOptions,
  coreActions: AppBrowserCoreActions,
  { activeTab }: Pick<AppBrowserWorkspaceState, "activeTab">,
): SidebarNavigationActions {
  return useSidebarNavigationActions(
    buildWorkspaceSidebarNavigationOptions(options, coreActions, activeTab),
  );
}
