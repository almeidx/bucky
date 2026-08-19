import { createPrefixPageListStatusActions } from "./prefixPageListStatus.js";
import {
  type PrefixPageListActions,
  type PrefixPageListActionsOptions,
} from "./prefixPageListTypes.js";
import { createPrefetchNextPageAction } from "./prefixPrefetchAction.js";
import {
  type PrefixPrefetchActions,
  type PrefixPrefetchActionsOptions,
} from "./prefixPrefetchTypes.js";
import { createRefreshPrefixAction } from "./prefixRefreshAction.js";
import {
  type PrefixRefreshActions,
  type PrefixRefreshActionsOptions,
} from "./prefixRefreshTypes.js";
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

export type { PrefixRefreshActions };

export function createPrefixRefreshActions({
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

export function usePrefixPrefetchActions({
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
}: PrefixPrefetchActionsOptions): PrefixPrefetchActions {
  return createPrefixPrefetchActions({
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
}

export function createPrefixPrefetchActions(
  options: PrefixPrefetchActionsOptions,
): PrefixPrefetchActions {
  return { prefetchNextPage: createPrefetchNextPageAction(options) };
}
