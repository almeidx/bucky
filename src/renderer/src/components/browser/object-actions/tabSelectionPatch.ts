import type { AppState, BrowseTabState, RendererSnapshot } from "../../../../../shared/types.js";

export interface TabSelectionPatch {
  selectedKeys: string[];
  selectedRowIds: string[];
}

export function patchTabSelectionInState(
  state: AppState,
  tabIdToPatch: BrowseTabState["id"],
  patch: TabSelectionPatch,
): AppState {
  return {
    ...state,
    tabs: state.tabs.map((item) => (item.id === tabIdToPatch ? { ...item, ...patch } : item)),
  };
}

export function applyTabSelectionPatch({
  applySnapshot,
  latestSnapshot,
  patch,
  tabId,
}: {
  applySnapshot(next: RendererSnapshot): void;
  latestSnapshot(): RendererSnapshot | undefined;
  patch: TabSelectionPatch;
  tabId: BrowseTabState["id"];
}): void {
  const currentSnapshot = latestSnapshot();
  if (!currentSnapshot) {
    return;
  }
  applySnapshot({
    ...currentSnapshot,
    state: patchTabSelectionInState(currentSnapshot.state, tabId, patch),
  });
}
