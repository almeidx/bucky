import type { AppState, ListPrefixResult } from "../../../../shared/types.js";
import { isActiveDialogSourceInState } from "../../state/dialogSourceStateGuards.js";
import type { RegionRetryOptions } from "./prefixPageListTypes.js";
import {
  prefixStateUpdateFailedObjectPage,
  refreshedPrefixObjectPage,
  refreshedPrefixTab,
  restoredPrefixTab,
} from "./prefixRefreshState.js";
import type { PrefixRefreshActionsOptions, PrefixRefreshTab } from "./prefixRefreshTypes.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";

interface HandlePrefixRefreshSuccessOptions {
  cancelState: PageListCancelState;
  options: PrefixRefreshActionsOptions;
  refreshOptions: RegionRetryOptions;
  result: ListPrefixResult;
  tab: PrefixRefreshTab;
}

export async function handlePrefixRefreshSuccess({
  cancelState,
  options,
  refreshOptions,
  result,
  tab,
}: HandlePrefixRefreshSuccessOptions): Promise<void> {
  const {
    api,
    applyTabState,
    isRowSoftCeilingReached,
    openRowSoftCeilingDialog,
    pageListRequests,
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
  const reachedCeiling = isRowSoftCeilingReached(result.rows.length, result.isTruncated);
  setObjectPage(refreshedPrefixObjectPage(result, reachedCeiling));
  updateVisibleBucketStatus(tab.bucket, "verified");
  if (reachedCeiling) {
    openRowSoftCeilingDialog(result.rows.length);
  }
  const nextTab = refreshOptions.restoreSelection
    ? restoredPrefixTab(tab, result.rows)
    : refreshedPrefixTab(tab);
  if (!pageListRequests.isCurrentPageListRequest(cancelState)) {
    return;
  }
  if (showStalePrefixRefreshStatus(refreshOptions)) {
    return;
  }
  let state: AppState;
  try {
    state = await api.updateTab(nextTab);
  } catch (error) {
    if (!pageListRequests.isCurrentPageListRequest(cancelState)) {
      return;
    }
    setObjectPage((current) => prefixStateUpdateFailedObjectPage(current, error, "refresh"));
    return;
  }
  if (!pageListRequests.isCurrentPageListRequest(cancelState)) {
    return;
  }
  if (
    showStalePrefixRefreshStatus(refreshOptions) ||
    (refreshOptions.source && !isActiveDialogSourceInState(state, refreshOptions.source))
  ) {
    return;
  }
  applyTabState(state);
}
