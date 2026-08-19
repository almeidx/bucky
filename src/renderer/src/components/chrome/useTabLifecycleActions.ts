import { useEffect, useRef, useState } from "react";
import { type BrowseTabState } from "../../../../shared/types.js";
import {
  type TabLifecycleActions,
  type TabLifecycleActionsOptions,
} from "./tabLifecycleActionTypes.js";
import { runTabActivation } from "./tabLifecycleActivationRunner.js";
import { createTabLifecycleCloseActions } from "./tabLifecycleCloseActions.js";
import { createTabLifecycleOpenActions } from "./tabLifecycleOpenActions.js";
export {
  STALE_TAB_ACTIVATION_STATUS,
  STALE_TAB_LIFECYCLE_STATUS,
  type TabLifecycleActions,
  type TabLifecycleActionsOptions,
  type TabLifecycleBucketListUpdater,
  type TabLifecycleFocusUpdater,
  type TabLifecycleTabActivationRequests,
} from "./tabLifecycleActionTypes.js";

export function useTabLifecycleActions(options: TabLifecycleActionsOptions): TabLifecycleActions {
  const pendingCloseRequests = useRef(new Map<BrowseTabState["id"], Promise<void>>());
  const actions = createTabLifecycleActions(options, pendingCloseRequests.current);
  const mountedRef = useRef(true);
  const newTabRequestRef = useRef<Promise<void> | undefined>(undefined);
  const [creatingNewTab, setCreatingNewTab] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  async function openNewTab(): Promise<void> {
    const inFlight = newTabRequestRef.current;
    if (inFlight) {
      return inFlight;
    }

    setCreatingNewTab(true);
    const request = actions.openNewTab();
    newTabRequestRef.current = request;
    try {
      await request;
    } finally {
      if (newTabRequestRef.current === request) {
        newTabRequestRef.current = undefined;
        if (mountedRef.current) {
          setCreatingNewTab(false);
        }
      }
    }
  }

  return { ...actions, creatingNewTab, openNewTab };
}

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

export function createTabLifecycleActivationActions({
  activeTab,
  api,
  applySnapshot,
  closeContextMenus,
  cleanupActions,
  focusActions,
  invalidateBucketListRequest,
  latestActiveTab,
  latestSnapshot,
  loadBuckets,
  refreshPrefix,
  setBuckets,
  setObjectPage,
  setOpeningBucket,
  setPreview,
  tabActivationRequests,
}: TabLifecycleActionsOptions): Pick<TabLifecycleActions, "activateTab"> {
  async function activateTab(tab: BrowseTabState): Promise<void> {
    await runTabActivation(tab, {
      activeTab,
      api,
      applySnapshot,
      closeContextMenus,
      cleanupActions,
      focusActions,
      invalidateBucketListRequest,
      latestActiveTab,
      latestSnapshot,
      loadBuckets,
      refreshPrefix,
      setBuckets,
      setObjectPage,
      setOpeningBucket,
      setPreview,
      tabActivationRequests,
    });
  }

  return { activateTab };
}
