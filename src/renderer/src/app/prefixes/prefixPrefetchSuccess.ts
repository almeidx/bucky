import type { ListPrefixResult } from "../../../../shared/types.js";
import { prefetchedNextPageObjectPage, prefetchedNextPageRows } from "./prefixPrefetchState.js";
import type { PrefixPrefetchResultHandlerOptions } from "./prefixPrefetchTypes.js";

interface HandlePrefixPrefetchSuccessOptions extends PrefixPrefetchResultHandlerOptions {
  result: ListPrefixResult;
}

export function handlePrefixPrefetchSuccess({
  cancelState,
  options,
  prefetchOptions,
  result,
  tab,
}: HandlePrefixPrefetchSuccessOptions): void {
  const {
    isRowSoftCeilingReached,
    openRowSoftCeilingDialog,
    page,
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
  const rows = prefetchedNextPageRows(page.rows, result);
  const reachedCeiling = isRowSoftCeilingReached(rows.length, result.isTruncated);
  setObjectPage(prefetchedNextPageObjectPage(rows, result, reachedCeiling));
  updateVisibleBucketStatus(tab.bucket, "verified");
  if (reachedCeiling) {
    openRowSoftCeilingDialog(rows.length);
  }
}
