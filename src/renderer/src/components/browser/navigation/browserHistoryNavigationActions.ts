import {
  browserHistoryMouseDirection,
  type BrowserHistoryMouseState,
  recordBrowserHistoryMouseEvent,
  shouldPreventNativeBrowserHistoryNavigation,
} from "./browserHistoryMouseState.js";

export interface BrowserHistoryNavigationMouseEvent {
  button: number;
  timeStamp: number;
  preventDefault(): void;
}

export interface BrowserHistoryNavigationActionsOptions {
  cleanupActions: {
    shouldIgnoreHistoryMouseNavigation(): boolean;
  };
  getHistoryMouseState(): BrowserHistoryMouseState;
  navigateHistory(direction: "back" | "forward"): void | Promise<void>;
  setHistoryMouseState(state: BrowserHistoryMouseState): void;
}

export interface BrowserHistoryNavigationActions {
  navigateFromMouseButton(event: BrowserHistoryNavigationMouseEvent): void;
  suppressNativeHistoryNavigation(event: BrowserHistoryNavigationMouseEvent): void;
}

export function createBrowserHistoryNavigationActions({
  cleanupActions,
  getHistoryMouseState,
  navigateHistory,
  setHistoryMouseState,
}: BrowserHistoryNavigationActionsOptions): BrowserHistoryNavigationActions {
  function suppressNativeHistoryNavigation(event: BrowserHistoryNavigationMouseEvent): void {
    if (shouldPreventNativeBrowserHistoryNavigation(event.button)) {
      event.preventDefault();
    }
  }

  function navigateFromMouseButton(event: BrowserHistoryNavigationMouseEvent): void {
    const direction = browserHistoryMouseDirection(event.button);
    if (!direction) {
      return;
    }
    event.preventDefault();
    if (cleanupActions.shouldIgnoreHistoryMouseNavigation()) {
      return;
    }
    const result = recordBrowserHistoryMouseEvent(getHistoryMouseState(), event);
    setHistoryMouseState(result.state);
    if (result.duplicate) {
      return;
    }
    void navigateHistory(direction);
  }

  return {
    navigateFromMouseButton,
    suppressNativeHistoryNavigation,
  };
}
