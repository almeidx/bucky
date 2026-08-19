import { vi } from "vitest";
import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  TabId,
} from "../../../../shared/types.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { BucketListNotice } from "../../state/bucketListStore.js";
import { createBucketListLoadActions } from "./bucketListLoadActionFactory.js";
import { type BucketListUpdater } from "./bucketListLoadActionTypes.js";

export const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

export type ListBuckets = (connectionId: ConnectionId) => Promise<BucketSummary[]>;

export function createHarness({
  activeTab = browseTab(),
  buckets: initialBuckets = [],
  isCurrentBucketListRequest = () => true,
  listBuckets = vi.fn<ListBuckets>(async () => []),
  notice: initialNotice,
}: {
  activeTab?: BrowseTabState;
  buckets?: BucketSummary[];
  isCurrentBucketListRequest?: (requestId: number) => boolean;
  listBuckets?: ListBuckets;
  notice?: BucketListNotice;
} = {}) {
  let requestId = 0;
  let buckets = initialBuckets;
  let notice = initialNotice;
  const noticeUpdates: Array<BucketListNotice | undefined> = [];
  const invalidateBucketListRequest = vi.fn<() => void>();
  const setBucketListNotice = vi.fn<(update: BucketListNotice | undefined) => void>((update) => {
    notice = update;
    noticeUpdates.push(update);
  });
  const setBuckets = vi.fn<(update: BucketListUpdater) => void>((update) => {
    buckets = typeof update === "function" ? update(buckets) : update;
  });
  const actions = createBucketListLoadActions({
    api: { listBuckets },
    bucketListRequests: {
      beginBucketListRequest: () => {
        requestId += 1;
        return requestId;
      },
      invalidateBucketListRequest,
      isCurrentBucketListRequest,
    },
    latestActiveTab: () => activeTab,
    setBucketListNotice,
    setBuckets,
  });

  return {
    actions,
    get buckets() {
      return buckets;
    },
    invalidateBucketListRequest,
    listBuckets,
    get notice() {
      return notice;
    },
    noticeUpdates,
    setBucketListNotice,
    setBuckets,
  };
}

export function source(): ConnectionDialogSource {
  return {
    tabId,
    connectionId,
  };
}

export function browseTab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: true,
    historyBack: [],
    historyForward: [],
    ...patch,
  };
}

export function bucket(name: string, overrides: Partial<BucketSummary> = {}): BucketSummary {
  return {
    name,
    status: "verified",
    manuallyPinned: false,
    ...overrides,
  };
}
