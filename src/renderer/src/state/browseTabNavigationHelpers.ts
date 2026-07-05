import type { BrowseLocation, BrowseTabState } from "../../../shared/types.js";

const HISTORY_MOUSE_BACK_BUTTON = 3;
const HISTORY_MOUSE_FORWARD_BUTTON = 4;
const MAX_NAVIGATION_HISTORY = 50;

export function isHistoryMouseButton(button: number): boolean {
  return historyMouseDirection(button) !== undefined;
}

export function historyMouseDirection(button: number): "back" | "forward" | undefined {
  if (button === HISTORY_MOUSE_BACK_BUTTON) {
    return "back";
  }
  if (button === HISTORY_MOUSE_FORWARD_BUTTON) {
    return "forward";
  }
  return undefined;
}

export function locationFromTab(tab: BrowseTabState): BrowseLocation {
  return {
    connectionId: tab.connectionId,
    bucket: tab.bucket,
    prefix: tab.prefix,
  };
}

export function historyForDestination(
  tab: BrowseTabState,
  destination: BrowseLocation,
): Pick<BrowseTabState, "historyBack" | "historyForward"> {
  const current = locationFromTab(tab);
  const sameBucket =
    current.connectionId === destination.connectionId && current.bucket === destination.bucket;
  if (!sameBucket) {
    return { historyBack: [], historyForward: [] };
  }
  if (current.prefix === destination.prefix) {
    return {
      historyBack: tab.historyBack ?? [],
      historyForward: tab.historyForward ?? [],
    };
  }
  return {
    historyBack: trimNavigationHistory([...(tab.historyBack ?? []), current]),
    historyForward: [],
  };
}

export function shellStatusForTab(tab?: BrowseTabState): string {
  if (!tab?.connectionId) {
    return "Choose a connection.";
  }
  if (!tab.bucket) {
    return "Choose a bucket.";
  }
  return "Refresh to load.";
}

export function trimNavigationHistory(history: BrowseLocation[]): BrowseLocation[] {
  return history.slice(-MAX_NAVIGATION_HISTORY);
}
