import {
  type ObjectDetailsActions,
  useObjectDetailsActions,
} from "../../components/browser/details/useObjectDetailsActions.js";
import {
  buildCoreDirectJumpOptions,
  buildCoreObjectDetailsOptions,
} from "./appBrowserCoreActionInputs.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { AppBrowserCoreState } from "./useAppBrowserCoreState.js";
import {
  type DirectJumpActions,
  useDirectJumpActions,
} from "../direct-jump/useDirectJumpActions.js";

export interface AppBrowserObjectCoreActions {
  directJumpActions: DirectJumpActions;
  objectDetailsActions: ObjectDetailsActions;
}

export function useAppBrowserObjectCoreActions(
  coreOptions: AppBrowserActionsOptions,
  { activeTab }: Pick<AppBrowserCoreState, "activeTab">,
): AppBrowserObjectCoreActions {
  const objectDetailsActions = useObjectDetailsActions(
    buildCoreObjectDetailsOptions(coreOptions, activeTab),
  );
  const directJumpActions = useDirectJumpActions(
    buildCoreDirectJumpOptions(coreOptions, objectDetailsActions, activeTab),
  );

  return { directJumpActions, objectDetailsActions };
}
