import type { AppState, BrowseTabState, TabId } from "../shared/types.js";
import { appStateAfterTabClose } from "../shared/modelTabState.js";

export function upsertMockTabState(state: AppState, tab: BrowseTabState): AppState {
  const tabs = state.tabs.some((item) => item.id === tab.id)
    ? state.tabs.map((item) => (item.id === tab.id ? tab : item))
    : [...state.tabs, tab];
  return {
    ...state,
    activeTabId: tab.id,
    tabs,
  };
}

export function closeMockTabState(state: AppState, closedTabId: TabId): AppState {
  return appStateAfterTabClose(state, closedTabId);
}

export function setMockLayoutState(state: AppState, layout: AppState["layout"]): AppState {
  return {
    ...state,
    layout,
  };
}
