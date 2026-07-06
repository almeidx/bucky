import { vi } from "vitest";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { createPrefixPrefetchActions } from "./prefixPrefetchRunner.js";
import { listResult, objectPage, tab } from "./prefixPrefetchRunnerTestFixtures.js";
import type { ListPrefix, UpdateVisibleBucketStatus } from "./prefixPrefetchRunnerTestTypes.js";
import type { PrefixPrefetchActionsOptions } from "./prefixPrefetchTypes.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";

export function createHarness(
  options: {
    activeTab?: BrowseTabState;
    cancelState?: PageListCancelState;
    isCurrentPageListRequest?: (cancelState: PageListCancelState) => boolean;
    isPrefetchContinuationActive?: (continuationToken: string) => boolean;
    isRowSoftCeilingReached?: (loadedCount: number, isTruncated: boolean) => boolean;
    listPrefix?: ListPrefix;
    page?: ReturnType<typeof objectPage>;
    showStalePrefixRefreshStatus?: PrefixPrefetchActionsOptions["showStalePrefixRefreshStatus"];
  } = {},
) {
  const activeTab = "activeTab" in options ? options.activeTab : tab();
  const cancelState = options.cancelState ?? {
    requestId: "prefetch-1",
    kind: "prefetch",
    canceled: false,
  };
  const isCurrentPageListRequest = options.isCurrentPageListRequest ?? (() => true);
  const isPrefetchContinuationActive = options.isPrefetchContinuationActive ?? (() => false);
  const isRowSoftCeilingReached = options.isRowSoftCeilingReached ?? (() => false);
  const listPrefix = options.listPrefix ?? vi.fn<ListPrefix>(async () => listResult());
  const initialPage = options.page ?? objectPage();
  const showStalePrefixRefreshStatus = options.showStalePrefixRefreshStatus ?? (() => false);
  let page = initialPage;
  const beginPageListRequest = vi.fn<(kind: PageListCancelState["kind"]) => PageListCancelState>(
    () => cancelState,
  );
  const finishPageListRequest = vi.fn<(cancelState: PageListCancelState) => void>();
  const openRowSoftCeilingDialog = vi.fn<(loadedCount: number) => void>();
  const setCanceledPageList = vi.fn<(cancelState: PageListCancelState) => void>();
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const setPrefetchContinuation = vi.fn<(continuationToken: string | undefined) => void>();
  const updateVisibleBucketStatus = vi.fn<UpdateVisibleBucketStatus>();
  const actions = createPrefixPrefetchActions({
    activeTab,
    api: { listPrefix },
    isRowSoftCeilingReached,
    openRowSoftCeilingDialog,
    page,
    pageListRequests: {
      beginPageListRequest,
      finishPageListRequest,
      isCurrentPageListRequest,
      isPrefetchContinuationActive,
      setPrefetchContinuation,
    },
    setCanceledPageList,
    setObjectPage,
    showStalePrefixRefreshStatus,
    updateVisibleBucketStatus,
  });

  return {
    actions,
    beginPageListRequest,
    cancelState,
    finishPageListRequest,
    get page() {
      return page;
    },
    listPrefix,
    openRowSoftCeilingDialog,
    setCanceledPageList,
    setPrefetchContinuation,
    updateVisibleBucketStatus,
  };
}
