import type { AppState, BrowseTabState, TabId } from "../shared/types.js";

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
  const remaining = state.tabs.filter((tab) => tab.id !== closedTabId);
  const tabs = remaining.length > 0 ? remaining : state.tabs;
  return {
    ...state,
    activeTabId: state.activeTabId === closedTabId ? tabs[0]?.id : state.activeTabId,
    tabs,
  };
}

export function setMockLayoutState(state: AppState, layout: AppState["layout"]): AppState {
  return {
    ...state,
    layout,
  };
}
