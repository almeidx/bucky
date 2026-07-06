import type { AppState, BrowseTabState } from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

export function clearedConnectionSelectionPatch(): Partial<BrowseTabState> {
  return {
    connectionId: undefined,
    bucket: undefined,
    prefix: "",
    filterText: "",
    sort: undefined,
    selectedKeys: [],
    selectedRowIds: [],
    loaded: false,
    historyBack: [],
    historyForward: [],
  };
}

export function appStateWithClearedActiveTab(
  state: AppState,
  patch: Partial<BrowseTabState>,
): AppState {
  return {
    ...state,
    tabs: state.tabs.map((item) => (item.id === state.activeTabId ? { ...item, ...patch } : item)),
  };
}

export function clearedConnectionObjectPage(status: string): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status,
    fullyLoaded: false,
  };
}
