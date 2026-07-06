import { buildWorkspaceLoadAllOptions } from "./appBrowserWorkspaceActionInputs.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { AppBrowserCoreActions } from "./useAppBrowserCoreActions.js";
import type { AppBrowserWorkspaceState } from "./useAppBrowserWorkspaceState.js";
import { type LoadAllActions, useLoadAllActions } from "../load-all/useLoadAllActions.js";

export function useAppBrowserLoadAllWorkspaceActions(
  options: AppBrowserActionsOptions,
  coreActions: AppBrowserCoreActions,
  { activeTab, dialog, page }: Pick<AppBrowserWorkspaceState, "activeTab" | "dialog" | "page">,
): LoadAllActions {
  return useLoadAllActions(
    buildWorkspaceLoadAllOptions(options, coreActions, dialog, page, activeTab),
  );
}
