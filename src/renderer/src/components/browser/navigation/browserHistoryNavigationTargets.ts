import type { BrowseLocation, BrowseTabState, ConnectionId } from "../../../../../shared/types.js";
import {
  locationFromTab,
  trimNavigationHistory,
} from "../../../state/browseTabNavigationHelpers.js";

export type BrowserNavigationDirection = "back" | "forward";

interface LoadedBrowseLocation extends BrowseLocation {
  connectionId: ConnectionId;
  bucket: string;
}

export interface HistoryNavigationTarget {
  destination: LoadedBrowseLocation;
  tab: BrowseTabState;
}

export function historyNavigationTarget(
  tab: BrowseTabState,
  direction: BrowserNavigationDirection,
): HistoryNavigationTarget | undefined {
  const back = tab.historyBack ?? [];
  const forward = tab.historyForward ?? [];
  const destination = direction === "back" ? back.at(-1) : forward.at(-1);
  if (!destination?.connectionId || !destination.bucket) {
    return undefined;
  }
  const current = locationFromTab(tab);
  return {
    destination: {
      connectionId: destination.connectionId,
      bucket: destination.bucket,
      prefix: destination.prefix,
    },
    tab: {
      ...tab,
      connectionId: destination.connectionId,
      bucket: destination.bucket,
      prefix: destination.prefix,
      sort: undefined,
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack:
        direction === "back" ? back.slice(0, -1) : trimNavigationHistory([...back, current]),
      historyForward:
        direction === "back" ? trimNavigationHistory([...forward, current]) : forward.slice(0, -1),
    },
  };
}
