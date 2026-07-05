import { handlePrefixPrefetchFailure } from "./prefixPrefetchFailure.js";
import { handlePrefixPrefetchSuccess } from "./prefixPrefetchSuccess.js";
import { loadingNextPageObjectPage, prefixPrefetchOptions } from "./prefixPrefetchState.js";
import type {
  PrefixPrefetchActions,
  PrefixPrefetchActionsOptions,
  PrefixPrefetchTab,
} from "./prefixPrefetchTypes.js";

export function createPrefetchNextPageAction(
  options: PrefixPrefetchActionsOptions,
): PrefixPrefetchActions["prefetchNextPage"] {
  const { api, page, pageListRequests, setObjectPage, showStalePrefixRefreshStatus } = options;

  return async function prefetchNextPage(): Promise<void> {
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
  activeTab,
  page,
}: PrefixPrefetchActionsOptions): PrefixPrefetchTab | undefined {
  if (!activeTab?.connectionId || !activeTab.bucket || !page.continuationToken || page.loading) {
    return undefined;
  }
  return activeTab as PrefixPrefetchTab;
}

function stopForPrefetchSoftCeiling({
  isRowSoftCeilingReached,
  openRowSoftCeilingDialog,
  page,
}: PrefixPrefetchActionsOptions): boolean {
  if (!isRowSoftCeilingReached(page.rows.length, page.isTruncated)) {
    return false;
  }
  openRowSoftCeilingDialog(page.rows.length);
  return true;
}
