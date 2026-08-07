import { createTabLifecycleActivationActions } from "./tabLifecycleActivationActions.js";
import { createTabLifecycleCloseActions } from "./tabLifecycleCloseActions.js";
import { createTabLifecycleOpenActions } from "./tabLifecycleOpenActions.js";
import type { BrowseTabState } from "../../../../shared/types.js";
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
  pendingCloseRequests?: Map<BrowseTabState["id"], Promise<void>>,
): TabLifecycleActions {
  const { activateTab } = createTabLifecycleActivationActions(options);
  const { closeActiveTab, closeTab, closeTabFromAuxClick } = createTabLifecycleCloseActions(
    options,
    pendingCloseRequests,
  );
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
