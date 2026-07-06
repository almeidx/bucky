import type { AppInteractionEffectsOptions } from "../effects/appInteractionEffectTypes.js";
import type { AppControllerSurfaceActionsOptions } from "./appControllerSurfaceActionTypes.js";

export function buildSurfaceNavigationActions({
  browserActions,
}: AppControllerSurfaceActionsOptions): AppInteractionEffectsOptions["navigationActions"] {
  const {
    browserNavigationActions: { navigateHistory, navigateUp },
    directJumpActions: { jumpPath },
    prefixPageListActions: { refreshPrefix },
    sidebarNavigationActions: { chooseBucket, selectConnection },
    tabLifecycleActions: { closeActiveTab, openNewTab },
  } = browserActions;

  return {
    chooseBucket,
    closeActiveTab,
    jumpPath,
    navigateHistory,
    navigateUp,
    openNewTab,
    refreshPrefix,
    selectConnection,
  };
}
