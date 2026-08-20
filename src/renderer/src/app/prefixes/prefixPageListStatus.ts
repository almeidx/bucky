import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";
import type { RegionRetryOptions } from "./prefixPageListTypes.js";
import {
  canceledPageListObjectPage,
  cancelingPageListObjectPage,
  cancelPageListFailureObjectPage,
  cancelPageListRequestStatusLabel,
  stalePrefixRefreshObjectPage,
} from "./prefixPageListStatusState.js";

interface PrefixPageListStatusActionsOptions {
  api: Pick<BuckyApi, "cancelListPrefixRequest">;
  latestActiveTab(): BrowseTabState | undefined;
  pageListRequests: {
    cancelPageListRequest(): PageListCancelState | undefined;
  };
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface PrefixPageListStatusActions {
  cancelPageListRequest(): void;
  setCanceledPageList(cancelState: PageListCancelState): void;
  showStalePrefixRefreshStatus(options: RegionRetryOptions): boolean;
}

export function createPrefixPageListStatusActions({
  api,
  latestActiveTab,
  pageListRequests,
  setObjectPage,
}: PrefixPageListStatusActionsOptions): PrefixPageListStatusActions {
  function cancelPageListRequest(): void {
    const cancelState = pageListRequests.cancelPageListRequest();
    if (!cancelState) {
      return;
    }
    const statusLabel = cancelPageListRequestStatusLabel(cancelState);
    void cancelListPrefixRequest(cancelState.requestId, statusLabel);
    setObjectPage((current) => cancelingPageListObjectPage(current, cancelState));
  }

  async function cancelListPrefixRequest(requestId: string, label: string): Promise<void> {
    try {
      await api.cancelListPrefixRequest(requestId);
    } catch (error) {
      setObjectPage((current) => cancelPageListFailureObjectPage(current, label, error));
    }
  }

  function setCanceledPageList(cancelState: PageListCancelState): void {
    setObjectPage((current) => canceledPageListObjectPage(current, cancelState));
  }

  function showStalePrefixRefreshStatus(options: RegionRetryOptions): boolean {
    if (!options.source || isActiveDialogSource(latestActiveTab(), options.source)) {
      return false;
    }
    setObjectPage((current) => stalePrefixRefreshObjectPage(current, options.staleStatus));
    return true;
  }

  return {
    cancelPageListRequest,
    setCanceledPageList,
    showStalePrefixRefreshStatus,
  };
}
