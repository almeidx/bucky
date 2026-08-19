import type { BrowseTabState } from "../../../../shared/types.js";
import type { RegionRetryOptions } from "./prefixPageListTypes.js";
import { handlePrefixRefreshFailure } from "./prefixRefreshFailure.js";
import { handlePrefixRefreshSuccess } from "./prefixRefreshSuccess.js";
import { loadingPrefixObjectPage, prefixRefreshOptions } from "./prefixRefreshState.js";
import type {
  PrefixRefreshActions,
  PrefixRefreshActionsOptions,
  PrefixRefreshTab,
} from "./prefixRefreshTypes.js";

export function createRefreshPrefixAction(
  options: PrefixRefreshActionsOptions,
): PrefixRefreshActions["refreshPrefix"] {
  const {
    api,
    directJumpRequests,
    pageListRequests,
    setObjectPage,
    setOpeningBucket,
    showStalePrefixRefreshStatus,
  } = options;

  return async function refreshPrefix(
    tab: BrowseTabState,
    retryOptions: RegionRetryOptions = {},
  ): Promise<void> {
    if (!tab.connectionId || !tab.bucket) {
      return;
    }
    const refreshTab = tab as PrefixRefreshTab;
    const refreshOptions = prefixRefreshOptions(refreshTab, retryOptions);
    setOpeningBucket(undefined);
    directJumpRequests.invalidateDirectJumpRequest();
    const cancelState = pageListRequests.beginPageListRequest("refresh");
    if (showStalePrefixRefreshStatus(refreshOptions)) {
      pageListRequests.finishPageListRequest(cancelState);
      return;
    }
    setObjectPage(loadingPrefixObjectPage);
    try {
      const result = await api.listPrefix({
        connectionId: refreshTab.connectionId,
        bucket: refreshTab.bucket,
        prefix: refreshTab.prefix,
        requestId: cancelState.requestId,
      });
      await handlePrefixRefreshSuccess({
        cancelState,
        options,
        refreshOptions,
        result,
        tab: refreshTab,
      });
    } catch (error) {
      handlePrefixRefreshFailure({
        cancelState,
        error,
        options,
        refreshOptions,
        tab: refreshTab,
      });
    } finally {
      pageListRequests.finishPageListRequest(cancelState);
    }
  };
}
