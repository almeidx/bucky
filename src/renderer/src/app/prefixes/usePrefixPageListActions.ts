import type { PrefixPageListActions, PrefixPageListActionsOptions } from "./prefixPageListTypes.js";
import { createPrefixPageListStatusActions } from "./prefixPageListStatus.js";
import { createPrefixRefreshActions } from "./prefixRefreshRunner.js";
import { usePrefixPrefetchActions } from "./usePrefixPrefetchActions.js";

export type { PrefixPageListActions, PrefixPageListActionsOptions } from "./prefixPageListTypes.js";

export function usePrefixPageListActions({
  activeTab,
  api,
  page,
  applyTabState,
  directJumpRequests,
  isRowSoftCeilingReached,
  latestActiveTab,
  openRowSoftCeilingDialog,
  pageListRequests,
  promptForRegionAdoption,
  setObjectPage,
  setOpeningBucket,
  updateVisibleBucketStatus,
}: PrefixPageListActionsOptions): PrefixPageListActions {
  const { cancelPageListRequest, setCanceledPageList, showStalePrefixRefreshStatus } =
    createPrefixPageListStatusActions({
      api,
      latestActiveTab,
      pageListRequests,
      setObjectPage,
    });
  const { refreshPrefix } = createPrefixRefreshActions({
    api,
    applyTabState,
    directJumpRequests,
    isRowSoftCeilingReached,
    openRowSoftCeilingDialog,
    pageListRequests,
    promptForRegionAdoption,
    setCanceledPageList,
    setObjectPage,
    setOpeningBucket,
    showStalePrefixRefreshStatus,
    updateVisibleBucketStatus,
  });

  const { prefetchNextPage } = usePrefixPrefetchActions({
    activeTab,
    api,
    isRowSoftCeilingReached,
    openRowSoftCeilingDialog,
    page,
    pageListRequests,
    setCanceledPageList,
    setObjectPage,
    showStalePrefixRefreshStatus,
    updateVisibleBucketStatus,
  });

  return {
    cancelPageListRequest,
    prefetchNextPage,
    refreshPrefix,
    setCanceledPageList,
    showStalePrefixRefreshStatus,
  };
}
