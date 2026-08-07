import type { AppState, TabId } from "./types.js";
import { createDefaultTab } from "./modelDefaults.js";

export function appStateAfterTabClose(state: AppState, closedTabId: TabId): AppState {
  const closedIndex = state.tabs.findIndex((tab) => tab.id === closedTabId);
  if (closedIndex === -1) {
    return state;
  }

  const remainingTabs = state.tabs.filter((tab) => tab.id !== closedTabId);
  const tabs = remainingTabs.length > 0 ? remainingTabs : [createDefaultTab()];
  const successorIndex = Math.min(closedIndex, tabs.length - 1);

  return {
    ...state,
    activeTabId: state.activeTabId === closedTabId ? tabs[successorIndex]!.id : state.activeTabId,
    tabs,
  };
}
