import type { AppState, ConnectionId } from "../../../../shared/types.js";
import {
  connectionSelectionSourceFromTab,
  isActiveConnectionSelectionSource,
  isConnectionSelectionTargetInState,
} from "../../utils/appHelpers.js";
import {
  connectionSwitchFailedObjectPage,
  emptyConnectionSelectionObjectPage,
  staleConnectionSelectionObjectPage,
} from "./sidebarNavigationObjectPageState.js";
import { connectionShellTabForSelection } from "./sidebarNavigationTabBuilders.js";
import type { SidebarNavigationActionsOptions } from "./sidebarNavigationTypes.js";
import type { SidebarNavigationStateActions } from "./sidebarNavigationStateActions.js";

type SidebarConnectionSelectionOptions = Pick<
  SidebarNavigationActionsOptions,
  | "activeTab"
  | "api"
  | "applySnapshot"
  | "latestActiveTab"
  | "latestSnapshot"
  | "loadBuckets"
  | "setBuckets"
  | "setObjectPage"
> & {
  stateActions: SidebarNavigationStateActions;
};

export function createSidebarConnectionSelectionActions({
  activeTab,
  api,
  applySnapshot,
  latestActiveTab,
  latestSnapshot,
  loadBuckets,
  setBuckets,
  setObjectPage,
  stateActions,
}: SidebarConnectionSelectionOptions): {
  selectConnection(connectionId: ConnectionId): Promise<void>;
} {
  async function selectConnection(connectionId: ConnectionId): Promise<void> {
    const source = connectionSelectionSourceFromTab(activeTab);
    stateActions.invalidateConnectionSelectionRequests();
    const nextTab = connectionShellTabForSelection(activeTab, connectionId);
    let state: AppState;
    try {
      state = await api.updateTab(nextTab);
    } catch (error) {
      setObjectPage((current) => connectionSwitchFailedObjectPage(current, error));
      return;
    }
    if (
      source &&
      (!isActiveConnectionSelectionSource(latestActiveTab(), source) ||
        !isConnectionSelectionTargetInState(state, source, connectionId))
    ) {
      setObjectPage(staleConnectionSelectionObjectPage);
      return;
    }
    const currentSnapshot = latestSnapshot();
    if (currentSnapshot) {
      applySnapshot({ ...currentSnapshot, state });
    }
    stateActions.clearSidebarNavigationState();
    setBuckets([]);
    setObjectPage(emptyConnectionSelectionObjectPage());
    await loadBuckets(connectionId, { source: { tabId: nextTab.id, connectionId } });
  }

  return { selectConnection };
}
