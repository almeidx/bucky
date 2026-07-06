import type { RegionRetryOptions } from "./prefixPageListTypes.js";
import { prefixRefreshFailureState } from "./prefixRefreshState.js";
import type { PrefixRefreshActionsOptions, PrefixRefreshTab } from "./prefixRefreshTypes.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";

interface HandlePrefixRefreshFailureOptions {
  cancelState: PageListCancelState;
  error: unknown;
  options: PrefixRefreshActionsOptions;
  refreshOptions: RegionRetryOptions;
  tab: PrefixRefreshTab;
}

export function handlePrefixRefreshFailure({
  cancelState,
  error,
  options,
  refreshOptions,
  tab,
}: HandlePrefixRefreshFailureOptions): void {
  const {
    pageListRequests,
    promptForRegionAdoption,
    setCanceledPageList,
    setObjectPage,
    showStalePrefixRefreshStatus,
    updateVisibleBucketStatus,
  } = options;
  if (!pageListRequests.isCurrentPageListRequest(cancelState)) {
    return;
  }
  if (showStalePrefixRefreshStatus(refreshOptions)) {
    return;
  }
  if (cancelState.canceled) {
    setCanceledPageList(cancelState);
    return;
  }
  if (
    promptForRegionAdoption(error, tab, {
      regionAdoptionAttempted: refreshOptions.regionAdoptionAttempted,
    })
  ) {
    return;
  }
  const failure = prefixRefreshFailureState(error);
  updateVisibleBucketStatus(tab.bucket, "error", failure.normalized);
  setObjectPage((current) => ({
    ...current,
    loading: false,
    status: failure.status,
  }));
}
