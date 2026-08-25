import type { ListPrefixResult } from "../../../../shared/types.js";
import {
  loadingNextPageObjectPage,
  prefetchRowSoftCeilingObjectPage,
  prefetchedNextPageObjectPage,
  prefetchedNextPageRows,
  prefixPrefetchFailureState,
  prefixPrefetchOptions,
} from "./prefixPrefetchState.js";
import type {
  PrefixPrefetchActions,
  PrefixPrefetchActionsOptions,
  PrefixPrefetchResultHandlerOptions,
  PrefixPrefetchTab,
} from "./prefixPrefetchTypes.js";

export function createPrefetchNextPageAction(
  options: PrefixPrefetchActionsOptions,
): PrefixPrefetchActions["prefetchNextPage"] {
  const { api, latestPage, pageListRequests, setObjectPage, showStalePrefixRefreshStatus } =
    options;

  return async function prefetchNextPage(): Promise<void> {
    const page = latestPage();
    const tab = runnablePrefixPrefetchTab(options);
    if (!tab || !page.continuationToken) {
      return;
    }
    const prefetchOptions = prefixPrefetchOptions(tab);
    if (pageListRequests.isPrefetchContinuationActive(page.continuationToken)) {
      return;
    }
    if (stopForPrefetchSoftCeiling(options)) {
      return;
    }
    pageListRequests.setPrefetchContinuation(page.continuationToken);
    const cancelState = pageListRequests.beginPageListRequest("prefetch");
    if (showStalePrefixRefreshStatus(prefetchOptions)) {
      pageListRequests.setPrefetchContinuation(undefined);
      pageListRequests.finishPageListRequest(cancelState);
      return;
    }
    setObjectPage(loadingNextPageObjectPage);
    try {
      const result = await api.listPrefix({
        connectionId: tab.connectionId,
        bucket: tab.bucket,
        prefix: tab.prefix,
        continuationToken: page.continuationToken,
        requestId: cancelState.requestId,
      });
      handlePrefixPrefetchSuccess({ cancelState, options, prefetchOptions, result, tab });
    } catch (error) {
      handlePrefixPrefetchFailure({ cancelState, error, options, prefetchOptions, tab });
    } finally {
      pageListRequests.setPrefetchContinuation(undefined);
      pageListRequests.finishPageListRequest(cancelState);
    }
  };
}

function runnablePrefixPrefetchTab({
  latestActiveTab,
  latestPage,
}: PrefixPrefetchActionsOptions): PrefixPrefetchTab | undefined {
  const activeTab = latestActiveTab();
  const page = latestPage();
  if (!activeTab?.connectionId || !activeTab.bucket || !page.continuationToken || page.loading) {
    return undefined;
  }
  return activeTab as PrefixPrefetchTab;
}

function stopForPrefetchSoftCeiling({
  isRowSoftCeilingReached,
  latestPage,
  openRowSoftCeilingDialog,
  setObjectPage,
}: PrefixPrefetchActionsOptions): boolean {
  const page = latestPage();
  if (!isRowSoftCeilingReached(page.rows.length, page.isTruncated)) {
    return false;
  }
  setObjectPage(prefetchRowSoftCeilingObjectPage);
  openRowSoftCeilingDialog(page.rows.length);
  return true;
}

interface HandlePrefixPrefetchFailureOptions extends PrefixPrefetchResultHandlerOptions {
  error: unknown;
}

function handlePrefixPrefetchFailure({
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
    continuationMessage: failure.status,
    continuationStatus: "failed",
    loading: false,
    status: failure.status,
  }));
}

interface HandlePrefixPrefetchSuccessOptions extends PrefixPrefetchResultHandlerOptions {
  result: ListPrefixResult;
}

function handlePrefixPrefetchSuccess({
  cancelState,
  options,
  prefetchOptions,
  result,
  tab,
}: HandlePrefixPrefetchSuccessOptions): void {
  const {
    isRowSoftCeilingReached,
    latestPage,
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
  if (showStalePrefixRefreshStatus(prefetchOptions)) {
    return;
  }
  if (cancelState.canceled) {
    setCanceledPageList(cancelState);
    return;
  }
  const rows = prefetchedNextPageRows(latestPage().rows, result);
  const reachedCeiling = isRowSoftCeilingReached(rows.length, result.isTruncated);
  setObjectPage(prefetchedNextPageObjectPage(rows, result, reachedCeiling));
  updateVisibleBucketStatus(tab.bucket, "verified");
  if (reachedCeiling) {
    openRowSoftCeilingDialog(rows.length);
  }
}
