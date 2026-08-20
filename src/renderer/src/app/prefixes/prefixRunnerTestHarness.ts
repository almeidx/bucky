import { vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  ListPrefixResult,
  NormalizedError,
  ObjectRow,
  TabId,
} from "../../../../shared/types.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import { createPrefixPrefetchActions } from "./usePrefixPageListActions.js";
import type { PrefixPrefetchActionsOptions } from "./prefixPrefetchTypes.js";
import { createRefreshPrefixAction } from "./prefixRefreshAction.js";
import type { PrefixRefreshActionsOptions } from "./prefixRefreshTypes.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";

export type ListPrefix = Pick<BuckyApi, "listPrefix">["listPrefix"];
export type UpdateVisibleBucketStatus = (
  bucketName: string,
  status: BucketSummary["status"],
  error?: NormalizedError,
) => void;

export const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

export const existingRow: ObjectRow = {
  id: "object:logs/existing.log",
  type: "object",
  key: "logs/existing.log",
  displayName: "existing.log",
};

export const nextRow: ObjectRow = {
  id: "object:logs/next.log",
  type: "object",
  key: "logs/next.log",
  displayName: "next.log",
};

export function objectPage(overrides: Partial<ObjectPageState> = {}): ObjectPageState {
  return {
    rows: [existingRow],
    continuationToken: "page-2",
    isTruncated: true,
    loading: false,
    status: "Loaded first page.",
    fullyLoaded: false,
    ...overrides,
  };
}

export function listResult(overrides: Partial<ListPrefixResult> = {}): ListPrefixResult {
  return {
    bucket: "example-backups",
    prefix: "logs/",
    rows: [nextRow],
    isTruncated: false,
    loadedCount: 2,
    statusMessage: "End of prefix.",
    ...overrides,
  };
}

export function tab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "logs/",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: true,
    ...overrides,
  };
}

export function createHarness(
  options: {
    activeTab?: BrowseTabState;
    cancelState?: PageListCancelState;
    isCurrentPageListRequest?: (cancelState: PageListCancelState) => boolean;
    isPrefetchContinuationActive?: (continuationToken: string) => boolean;
    isRowSoftCeilingReached?: (loadedCount: number, isTruncated: boolean) => boolean;
    listPrefix?: ListPrefix;
    page?: ObjectPageState;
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
    api: { listPrefix },
    isRowSoftCeilingReached,
    latestActiveTab: () => activeTab,
    latestPage: () => page,
    openRowSoftCeilingDialog,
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

export function createRefreshHarness(
  options: { listPrefix?: PrefixRefreshActionsOptions["api"]["listPrefix"] } = {},
) {
  const cancelState: PageListCancelState = {
    canceled: false,
    kind: "refresh",
    requestId: "refresh-1",
  };
  const listPrefix =
    options.listPrefix ??
    vi.fn<PrefixRefreshActionsOptions["api"]["listPrefix"]>(async () => listResult());
  const beginPageListRequest = vi.fn<
    PrefixRefreshActionsOptions["pageListRequests"]["beginPageListRequest"]
  >(() => cancelState);
  const finishPageListRequest = vi.fn<(cancelState: PageListCancelState) => void>();
  const invalidateDirectJumpRequest = vi.fn<() => void>();
  const setObjectPage = vi.fn<PrefixRefreshActionsOptions["setObjectPage"]>();
  const setOpeningBucket = vi.fn<PrefixRefreshActionsOptions["setOpeningBucket"]>();
  const refreshPrefix = createRefreshPrefixAction({
    api: {
      listPrefix,
      updateTab: vi.fn<PrefixRefreshActionsOptions["api"]["updateTab"]>(),
    },
    applyTabState: vi.fn<PrefixRefreshActionsOptions["applyTabState"]>(),
    directJumpRequests: { invalidateDirectJumpRequest },
    isRowSoftCeilingReached: vi.fn<PrefixRefreshActionsOptions["isRowSoftCeilingReached"]>(
      () => false,
    ),
    openRowSoftCeilingDialog: vi.fn<(loadedCount: number) => void>(),
    pageListRequests: {
      beginPageListRequest,
      finishPageListRequest,
      isCurrentPageListRequest: vi.fn<
        PrefixRefreshActionsOptions["pageListRequests"]["isCurrentPageListRequest"]
      >(() => true),
    },
    promptForRegionAdoption: vi.fn<PrefixRefreshActionsOptions["promptForRegionAdoption"]>(
      () => false,
    ),
    setCanceledPageList: vi.fn<PrefixRefreshActionsOptions["setCanceledPageList"]>(),
    setObjectPage,
    setOpeningBucket,
    showStalePrefixRefreshStatus: vi.fn<
      PrefixRefreshActionsOptions["showStalePrefixRefreshStatus"]
    >(() => false),
    updateVisibleBucketStatus: vi.fn<PrefixRefreshActionsOptions["updateVisibleBucketStatus"]>(),
  });

  return {
    beginPageListRequest,
    cancelState,
    finishPageListRequest,
    invalidateDirectJumpRequest,
    listPrefix,
    refreshPrefix,
    setObjectPage,
    setOpeningBucket,
  };
}
