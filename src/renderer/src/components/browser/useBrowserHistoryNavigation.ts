import { useEffect, useRef } from "react";
import { createBrowserHistoryNavigationActions } from "./browserHistoryNavigationActions.js";
import type { BrowserHistoryMouseState } from "./browserHistoryMouseState.js";

interface BrowserHistoryNavigationOptions {
  cleanupActions: {
    shouldIgnoreHistoryMouseNavigation(): boolean;
  };
  navigateHistory(direction: "back" | "forward"): void | Promise<void>;
}

export function useBrowserHistoryNavigation({
  cleanupActions,
  navigateHistory,
}: BrowserHistoryNavigationOptions): void {
  const historyMouseStateRef = useRef<BrowserHistoryMouseState>({});

  useEffect(() => {
    const { navigateFromMouseButton, suppressNativeHistoryNavigation } =
      createBrowserHistoryNavigationActions({
        cleanupActions,
        getHistoryMouseState: () => historyMouseStateRef.current,
        navigateHistory,
        setHistoryMouseState: (state) => {
          historyMouseStateRef.current = state;
        },
      });
    window.addEventListener("mousedown", suppressNativeHistoryNavigation, { capture: true });
    window.addEventListener("mouseup", navigateFromMouseButton, { capture: true });
    window.addEventListener("auxclick", navigateFromMouseButton, { capture: true });
    return () => {
      window.removeEventListener("mousedown", suppressNativeHistoryNavigation, { capture: true });
      window.removeEventListener("mouseup", navigateFromMouseButton, { capture: true });
      window.removeEventListener("auxclick", navigateFromMouseButton, { capture: true });
    };
  }, [cleanupActions, navigateHistory]);
}
