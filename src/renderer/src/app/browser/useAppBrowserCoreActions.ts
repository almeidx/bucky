import type { BrowserNavigationActions } from "../../components/browser/navigation/useBrowserNavigationActions.js";
import type { ObjectDetailsActions } from "../../components/browser/details/useObjectDetailsActions.js";
import type { ViewStateActions } from "../../components/browser/view-state/useViewStateActions.js";
import type { TabLifecycleActions } from "../../components/chrome/useTabLifecycleActions.js";
import type { RegionAdoptionConfirmationActions } from "../region-adoption/useRegionAdoptionActions.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { PrefixPageListActions } from "../prefixes/prefixPageListTypes.js";
import { useAppBrowserCoreState } from "./useAppBrowserCoreState.js";
import { useAppBrowserNavigationCoreActions } from "./useAppBrowserNavigationCoreActions.js";
import { useAppBrowserObjectCoreActions } from "./useAppBrowserObjectCoreActions.js";
import { useAppBrowserPrefixCoreActions } from "./useAppBrowserPrefixCoreActions.js";
import type { DirectJumpActions } from "../direct-jump/useDirectJumpActions.js";

export interface AppBrowserCoreActions {
  browserNavigationActions: BrowserNavigationActions;
  directJumpActions: DirectJumpActions;
  objectDetailsActions: ObjectDetailsActions;
  onTableScroll(): void;
  prefixPageListActions: PrefixPageListActions;
  regionAdoptionActions: RegionAdoptionConfirmationActions;
  tabLifecycleActions: TabLifecycleActions;
  viewStateActions: ViewStateActions;
}

export function useAppBrowserCoreActions({
  refs,
  ...options
}: AppBrowserActionsOptions): AppBrowserCoreActions {
  const coreOptions = { refs, ...options };
  const coreState = useAppBrowserCoreState();
  const { onTableScroll, prefixPageListActions, tabLifecycleActions } =
    useAppBrowserPrefixCoreActions(coreOptions, coreState);
  const { directJumpActions, objectDetailsActions } = useAppBrowserObjectCoreActions(
    coreOptions,
    coreState,
  );
  const { browserNavigationActions, regionAdoptionActions, viewStateActions } =
    useAppBrowserNavigationCoreActions(coreOptions, coreState, {
      directJumpActions,
      objectDetailsActions,
      prefixPageListActions,
    });

  return {
    browserNavigationActions,
    directJumpActions,
    objectDetailsActions,
    onTableScroll,
    prefixPageListActions,
    regionAdoptionActions,
    tabLifecycleActions,
    viewStateActions,
  };
}
