import { useEffect, useRef, useState } from "react";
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
  const actions = createTabLifecycleActions(options);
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
