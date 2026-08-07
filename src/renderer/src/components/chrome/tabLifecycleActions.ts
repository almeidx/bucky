import { createTabLifecycleActivationActions } from "./tabLifecycleActivationActions.js";
import { createTabLifecycleCloseActions } from "./tabLifecycleCloseActions.js";
import { createTabLifecycleOpenActions } from "./tabLifecycleOpenActions.js";
import type { TabLifecycleActions, TabLifecycleActionsOptions } from "./tabLifecycleActionTypes.js";

export {
  STALE_TAB_ACTIVATION_STATUS,
  STALE_TAB_LIFECYCLE_STATUS,
  type TabLifecycleActions,
  type TabLifecycleActionsOptions,
  type TabLifecycleBucketListUpdater,
  type TabLifecycleFocusUpdater,
  type TabLifecycleTabActivationRequests,
} from "./tabLifecycleActionTypes.js";

export function createTabLifecycleActions(
  options: TabLifecycleActionsOptions,
): TabLifecycleActions {
  const { activateTab } = createTabLifecycleActivationActions(options);
  const { closeActiveTab, closeTab, closeTabFromAuxClick } =
    createTabLifecycleCloseActions(options);
  const { openNewTab } = createTabLifecycleOpenActions(options);

  return {
    activateTab,
    closeActiveTab,
    closeTab,
    closeTabFromAuxClick,
    creatingNewTab: false,
    openNewTab,
  };
}
