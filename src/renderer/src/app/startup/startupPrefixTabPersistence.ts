import type { BrowseTabState } from "../../../../shared/types.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";
import {
  prefixStateUpdateFailedObjectPage,
  refreshedPrefixTab,
} from "../prefixes/prefixRefreshState.js";
import {
  isStartupPrefixSourceActive,
  isStartupPrefixSourceActiveInState,
  showStaleStartupPrefixStatus,
  type StartupPrefixSource,
} from "./startupPrefixActivationGuards.js";
import type { StartupPrefixRunnerDependencies } from "./startupPrefixRunnerTypes.js";

export async function persistStartupPrefixTabState({
  active,
  cancelState,
  dependencies,
  startupSource,
}: {
  active: BrowseTabState;
  cancelState: PageListCancelState;
  dependencies: StartupPrefixRunnerDependencies;
  startupSource: StartupPrefixSource;
}): Promise<void> {
  const {
    api,
    applyTabState,
    latestActiveTab,
    pageListRequests,
    setCanceledPageList,
    setObjectPage,
  } = dependencies;
  const nextTab = refreshedPrefixTab(active);
  if (!pageListRequests.isCurrentPageListRequest(cancelState)) {
    return;
  }
  try {
    const state = await api.updateTab(nextTab);
    if (!pageListRequests.isCurrentPageListRequest(cancelState)) {
      return;
    }
    if (cancelState.canceled) {
      setCanceledPageList(cancelState);
      return;
    }
    if (
      !isStartupPrefixSourceActive(latestActiveTab, startupSource) ||
      !isStartupPrefixSourceActiveInState(state, startupSource)
    ) {
      showStaleStartupPrefixStatus({ setObjectPage });
      return;
    }
    applyTabState(state);
  } catch (error) {
    if (!pageListRequests.isCurrentPageListRequest(cancelState)) {
      return;
    }
    if (cancelState.canceled) {
      setCanceledPageList(cancelState);
      return;
    }
    setObjectPage((current) => prefixStateUpdateFailedObjectPage(current, error));
  }
}
