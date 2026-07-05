import { prefixPrefetchFailureState } from "./prefixPrefetchState.js";
import type { PrefixPrefetchResultHandlerOptions } from "./prefixPrefetchTypes.js";

interface HandlePrefixPrefetchFailureOptions extends PrefixPrefetchResultHandlerOptions {
  error: unknown;
}

export function handlePrefixPrefetchFailure({
  cancelState,
  error,
  options,
  prefetchOptions,
  tab,
}: HandlePrefixPrefetchFailureOptions): void {
  const {
    pageListRequests,
    setCanceledPageList,
    setObjectPage,
    showStalePrefixRefreshStatus,
    updateVisibleBucketStatus,
  } = options;
  if (!pageListRequests.isCurrentPageListRequest(cancelState)) {
    return;
  }
  if (showStalePrefixRefreshStatus(prefetchOptions)) {
    return;
  }
  if (cancelState.canceled) {
    setCanceledPageList(cancelState);
    return;
  }
  const failure = prefixPrefetchFailureState(error);
  updateVisibleBucketStatus(tab.bucket, "error", failure.normalized);
  setObjectPage((current) => ({
    ...current,
    loading: false,
    status: failure.status,
  }));
}
