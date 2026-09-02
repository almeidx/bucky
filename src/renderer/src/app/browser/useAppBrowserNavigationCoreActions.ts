import { useState } from "react";
import {
  type BrowserNavigationActions,
  useBrowserNavigationActions,
} from "../../components/browser/navigation/useBrowserNavigationActions.js";
import { createTabWriteQueue } from "../../components/browser/view-state/tabWriteQueue.js";
import type { ObjectDetailsActions } from "../../components/browser/details/useObjectDetailsActions.js";
import {
  type ViewStateActions,
  useViewStateActions,
} from "../../components/browser/view-state/useViewStateActions.js";
import {
  buildCoreBrowserNavigationOptions,
  buildCoreRegionAdoptionOptions,
  buildCoreViewStateOptions,
} from "./appBrowserCoreActionInputs.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { PrefixPageListActions } from "../prefixes/prefixPageListTypes.js";
import type { DirectJumpActions } from "../direct-jump/useDirectJumpActions.js";
import {
  type RegionAdoptionConfirmationActions,
  useRegionAdoptionConfirmationActions,
} from "../region-adoption/useRegionAdoptionActions.js";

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
  {
    directJumpActions,
    objectDetailsActions,
    prefixPageListActions,
  }: AppBrowserNavigationCoreActionDependencies,
): AppBrowserNavigationCoreActions {
  const regionAdoptionActions = useRegionAdoptionConfirmationActions(
    buildCoreRegionAdoptionOptions(coreOptions, prefixPageListActions, directJumpActions),
  );
  const [tabWriteQueue] = useState(createTabWriteQueue);
  const viewStateActions = useViewStateActions(
    buildCoreViewStateOptions(coreOptions, tabWriteQueue),
  );
  const browserNavigationActions = useBrowserNavigationActions(
    buildCoreBrowserNavigationOptions(
      coreOptions,
      prefixPageListActions,
      objectDetailsActions,
      tabWriteQueue,
    ),
  );

  return { browserNavigationActions, regionAdoptionActions, viewStateActions };
}
