import { createPrefixPageListStatusActions } from "./prefixPageListStatus.js";
import type { PrefixPageListActions, PrefixPageListActionsOptions } from "./prefixPageListTypes.js";
import { createPrefetchNextPageAction } from "./prefixPrefetchAction.js";
import type { PrefixPrefetchActions, PrefixPrefetchActionsOptions } from "./prefixPrefetchTypes.js";
import { createRefreshPrefixAction } from "./prefixRefreshAction.js";
import type { PrefixRefreshActions, PrefixRefreshActionsOptions } from "./prefixRefreshTypes.js";

export function usePrefixPageListActions({
  api,
  applyTabState,
  directJumpRequests,
  isRowSoftCeilingReached,
  latestActiveTab,
  latestPage,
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
    api,
    isRowSoftCeilingReached,
    latestActiveTab,
    latestPage,
    openRowSoftCeilingDialog,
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

export type { PrefixRefreshActions };

function createPrefixRefreshActions({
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
}: PrefixRefreshActionsOptions): PrefixRefreshActions {
  return {
    refreshPrefix: createRefreshPrefixAction({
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
    }),
  };
}

export type { PrefixPrefetchActions };

function usePrefixPrefetchActions({
  api,
  isRowSoftCeilingReached,
  latestActiveTab,
  latestPage,
  openRowSoftCeilingDialog,
  pageListRequests,
  setCanceledPageList,
  setObjectPage,
  showStalePrefixRefreshStatus,
  updateVisibleBucketStatus,
}: PrefixPrefetchActionsOptions): PrefixPrefetchActions {
  return createPrefixPrefetchActions({
    api,
    isRowSoftCeilingReached,
    latestActiveTab,
    latestPage,
    openRowSoftCeilingDialog,
    pageListRequests,
    setCanceledPageList,
    setObjectPage,
    showStalePrefixRefreshStatus,
    updateVisibleBucketStatus,
  });
}

export function createPrefixPrefetchActions(
  options: PrefixPrefetchActionsOptions,
): PrefixPrefetchActions {
  return { prefetchNextPage: createPrefetchNextPageAction(options) };
}
