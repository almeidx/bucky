import type { BrowseTabState, RendererSnapshot } from "../../../../shared/types.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";
import {
  isStartupPrefixSourceActive,
  showStaleStartupPrefixStatus,
  type StartupPrefixSource,
} from "./startupPrefixActivationGuards.js";
import {
  startupPrefixRefreshToLoadObjectPage,
  startupRegionMismatchDialogState,
} from "./startupPrefixState.js";
import type { StartupPrefixRunnerDependencies } from "./startupPrefixRunnerTypes.js";

export function handleStartupPrefixLoadFailure({
  active,
  cancelState,
  dependencies,
  error,
  next,
  startupSource,
}: {
  active: BrowseTabState;
  cancelState: PageListCancelState;
  dependencies: StartupPrefixRunnerDependencies;
  error: unknown;
  next: RendererSnapshot;
  startupSource: StartupPrefixSource;
}): void {
  const { latestActiveTab, pageListRequests, setCanceledPageList, setDialog, setObjectPage } =
    dependencies;
  if (!pageListRequests.isCurrentPageListRequest(cancelState)) {
    return;
  }
  if (!isStartupPrefixSourceActive(latestActiveTab, startupSource)) {
    showStaleStartupPrefixStatus({ setObjectPage });
    return;
  }
  if (cancelState.canceled) {
    setCanceledPageList(cancelState);
    return;
  }
  const regionDialog = startupRegionMismatchDialogState({
    active,
    error,
    snapshot: next,
  });
  if (regionDialog) {
    setDialog(regionDialog);
  }
  setObjectPage(startupPrefixRefreshToLoadObjectPage);
}
