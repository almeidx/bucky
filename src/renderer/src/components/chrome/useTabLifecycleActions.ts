import {
  createTabLifecycleActions,
  type TabLifecycleActions,
  type TabLifecycleActionsOptions,
} from "./tabLifecycleActions.js";

export {
  createTabLifecycleActions,
  STALE_TAB_ACTIVATION_STATUS,
  STALE_TAB_LIFECYCLE_STATUS,
  type TabLifecycleActions,
  type TabLifecycleActionsOptions,
  type TabLifecycleBucketListUpdater,
  type TabLifecycleFocusUpdater,
  type TabLifecycleTabActivationRequests,
} from "./tabLifecycleActions.js";

export function useTabLifecycleActions(options: TabLifecycleActionsOptions): TabLifecycleActions {
  return createTabLifecycleActions(options);
}
