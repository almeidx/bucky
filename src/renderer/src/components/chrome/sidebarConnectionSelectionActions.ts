import type { AppState, ConnectionId } from "../../../../shared/types.js";
import { isActiveConnectionSelectionSource } from "../../state/dialogSourceActiveGuards.js";
import { connectionSelectionSourceFromTab } from "../../state/dialogSourceFactories.js";
import { isConnectionSelectionTargetInState } from "../../state/dialogSourceStateGuards.js";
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
  | "api"
  | "applySnapshot"
  | "latestActiveTab"
  | "latestSnapshot"
  | "loadBuckets"
  | "setBuckets"
  | "setObjectPage"
  | "setOpeningBucket"
  | "setSwitchingConnectionId"
  | "tabActivationRequests"
> & {
  stateActions: SidebarNavigationStateActions;
};

export function createSidebarConnectionSelectionActions({
  api,
  applySnapshot,
  latestActiveTab,
  latestSnapshot,
  loadBuckets,
  setBuckets,
  setObjectPage,
  setOpeningBucket,
  setSwitchingConnectionId,
  stateActions,
  tabActivationRequests,
}: SidebarConnectionSelectionOptions): {
  selectConnection(connectionId: ConnectionId): Promise<void>;
} {
  async function selectConnection(connectionId: ConnectionId): Promise<void> {
    const activeTab = latestActiveTab();
    if (activeTab?.connectionId === connectionId) {
      return;
    }
    const source = connectionSelectionSourceFromTab(activeTab);
    const requestId = tabActivationRequests.beginTabActivationRequest();
    stateActions.invalidateConnectionSelectionRequests();
    setOpeningBucket(undefined);
    setSwitchingConnectionId(connectionId);
    const nextTab = connectionShellTabForSelection(activeTab, connectionId);
    let state: AppState;
    try {
      state = await api.updateTab(nextTab);
    } catch (error) {
      if (tabActivationRequests.isCurrentTabActivationRequest(requestId)) {
        setObjectPage((current) => connectionSwitchFailedObjectPage(current, error));
        clearSwitchingConnection(connectionId);
      }
      return;
    }
    if (!tabActivationRequests.isCurrentTabActivationRequest(requestId)) {
      return;
    }
    const latestTab = latestActiveTab();
    if (
      source &&
      (!isConnectionSelectionTargetInState(state, source, connectionId) ||
        (!isActiveConnectionSelectionSource(latestTab, source) &&
          !isAppliedConnectionSelectionTarget(latestTab, source.tabId, connectionId)))
    ) {
      setObjectPage(staleConnectionSelectionObjectPage);
      clearSwitchingConnection(connectionId);
      return;
    }
    const currentSnapshot = latestSnapshot();
    if (currentSnapshot) {
      applySnapshot({ ...currentSnapshot, state });
    }
    stateActions.clearSidebarNavigationState();
    setBuckets([]);
    setObjectPage(emptyConnectionSelectionObjectPage());
    clearSwitchingConnection(connectionId);
    await loadBuckets(connectionId, { source: { tabId: nextTab.id, connectionId } });
  }

  function clearSwitchingConnection(connectionId: ConnectionId): void {
    setSwitchingConnectionId((current) => (current === connectionId ? undefined : current));
  }

  return { selectConnection };
}

function isAppliedConnectionSelectionTarget(
  tab: ReturnType<SidebarConnectionSelectionOptions["latestActiveTab"]>,
  tabId: AppState["activeTabId"],
  connectionId: ConnectionId,
): boolean {
  if (!tab) {
    return false;
  }
  return (
    tab.id === tabId &&
    tab.connectionId === connectionId &&
    tab.bucket === undefined &&
    tab.prefix === ""
  );
}
