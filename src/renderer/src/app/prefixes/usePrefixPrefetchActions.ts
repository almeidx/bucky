import { createPrefixPrefetchActions } from "./prefixPrefetchActionFactory.js";
import type { PrefixPrefetchActions, PrefixPrefetchActionsOptions } from "./prefixPrefetchTypes.js";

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
