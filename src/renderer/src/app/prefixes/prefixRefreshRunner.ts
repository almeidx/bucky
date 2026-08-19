import { createRefreshPrefixAction } from "./prefixRefreshAction.js";
import type { PrefixRefreshActions, PrefixRefreshActionsOptions } from "./prefixRefreshTypes.js";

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
