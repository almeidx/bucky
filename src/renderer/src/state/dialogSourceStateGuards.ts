import type { AppState, BrowseTabState, ConnectionId } from "../../../shared/types.js";
import type {
  ConnectionDialogSource,
  ConnectionSelectionSource,
  DialogSource,
} from "./dialogSources.js";
import {
  isActiveConnectionDialogSource,
  isActiveDialogSource,
} from "./dialogSourceActiveGuards.js";

export function isActiveDialogSourceInState(state: AppState, source: DialogSource): boolean {
  return isActiveDialogSource(
    state.tabs.find((tab) => tab.id === state.activeTabId),
    source,
  );
}

export function isActiveConnectionDialogSourceInState(
  state: AppState,
  source: ConnectionDialogSource,
): boolean {
  return isActiveConnectionDialogSource(
    state.tabs.find((tab) => tab.id === state.activeTabId),
    source,
  );
}

export function isConnectionSelectionTargetInState(
  state: AppState,
  source: ConnectionSelectionSource,
  connectionId: ConnectionId,
): boolean {
  const tab = state.tabs.find((item) => item.id === state.activeTabId);
  return (
    tab?.id === source.tabId &&
    tab.connectionId === connectionId &&
    tab.bucket === undefined &&
    tab.prefix === ""
  );
}

export function isTabActivationTargetInState(state: AppState, target: BrowseTabState): boolean {
  const tab = state.tabs.find((item) => item.id === state.activeTabId);
  return (
    tab?.id === target.id &&
    tab.connectionId === target.connectionId &&
    tab.bucket === target.bucket &&
    tab.prefix === target.prefix
  );
}
