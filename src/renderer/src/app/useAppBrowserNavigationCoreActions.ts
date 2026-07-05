import {
  type BrowserNavigationActions,
  useBrowserNavigationActions,
} from "../components/browser/useBrowserNavigationActions.js";
import type { ObjectDetailsActions } from "../components/browser/useObjectDetailsActions.js";
import {
  type ViewStateActions,
  useViewStateActions,
} from "../components/browser/useViewStateActions.js";
import {
  buildCoreBrowserNavigationOptions,
  buildCoreRegionAdoptionOptions,
  buildCoreViewStateOptions,
} from "./appBrowserCoreActionInputs.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { AppBrowserCoreState } from "./useAppBrowserCoreState.js";
import type { PrefixPageListActions } from "./prefixPageListTypes.js";
import type { DirectJumpActions } from "./useDirectJumpActions.js";
import {
  type RegionAdoptionConfirmationActions,
  useRegionAdoptionConfirmationActions,
} from "./useRegionAdoptionActions.js";

export interface AppBrowserNavigationCoreActionDependencies {
  directJumpActions: DirectJumpActions;
  objectDetailsActions: ObjectDetailsActions;
  prefixPageListActions: PrefixPageListActions;
}

export interface AppBrowserNavigationCoreActions {
  browserNavigationActions: BrowserNavigationActions;
  regionAdoptionActions: RegionAdoptionConfirmationActions;
  viewStateActions: ViewStateActions;
}

export function useAppBrowserNavigationCoreActions(
  coreOptions: AppBrowserActionsOptions,
  { activeTab, dialog }: Pick<AppBrowserCoreState, "activeTab" | "dialog">,
  {
    directJumpActions,
    objectDetailsActions,
    prefixPageListActions,
  }: AppBrowserNavigationCoreActionDependencies,
): AppBrowserNavigationCoreActions {
  const regionAdoptionActions = useRegionAdoptionConfirmationActions(
    buildCoreRegionAdoptionOptions(coreOptions, prefixPageListActions, directJumpActions, dialog),
  );
  const viewStateActions = useViewStateActions(buildCoreViewStateOptions(coreOptions, activeTab));
  const browserNavigationActions = useBrowserNavigationActions(
    buildCoreBrowserNavigationOptions(
      coreOptions,
      prefixPageListActions,
      objectDetailsActions,
      activeTab,
    ),
  );

  return { browserNavigationActions, regionAdoptionActions, viewStateActions };
}
