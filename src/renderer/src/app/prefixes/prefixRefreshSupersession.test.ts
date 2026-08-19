import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, ConnectionId, TabId } from "../../../../shared/types.js";
import { createRefreshPrefixAction } from "./prefixRefreshAction.js";
import type { PrefixRefreshActionsOptions } from "./prefixRefreshTypes.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";

describe("prefix refresh supersession", () => {
  it("clears a bucket pending marker before starting a refresh request", async () => {
    const listing = Promise.withResolvers<never>();
    const cancelState: PageListCancelState = {
      canceled: false,
      kind: "refresh",
      requestId: "refresh-1",
    };
    const setOpeningBucket = vi.fn<PrefixRefreshActionsOptions["setOpeningBucket"]>();
    const refreshPrefix = createRefreshPrefixAction({
      api: {
        listPrefix: vi.fn<PrefixRefreshActionsOptions["api"]["listPrefix"]>(() => listing.promise),
        updateTab: vi.fn<PrefixRefreshActionsOptions["api"]["updateTab"]>(),
      },
      applyTabState: vi.fn<PrefixRefreshActionsOptions["applyTabState"]>(),
      directJumpRequests: { invalidateDirectJumpRequest: vi.fn<() => void>() },
      isRowSoftCeilingReached: vi.fn<PrefixRefreshActionsOptions["isRowSoftCeilingReached"]>(
        () => false,
      ),
      openRowSoftCeilingDialog: vi.fn<() => void>(),
      pageListRequests: {
        beginPageListRequest: vi.fn<
          PrefixRefreshActionsOptions["pageListRequests"]["beginPageListRequest"]
        >(() => cancelState),
        finishPageListRequest: vi.fn<() => void>(),
        isCurrentPageListRequest: vi.fn<
          PrefixRefreshActionsOptions["pageListRequests"]["isCurrentPageListRequest"]
        >(() => true),
      },
      promptForRegionAdoption: vi.fn<PrefixRefreshActionsOptions["promptForRegionAdoption"]>(
        () => false,
      ),
      setCanceledPageList: vi.fn<PrefixRefreshActionsOptions["setCanceledPageList"]>(),
      setObjectPage: vi.fn<PrefixRefreshActionsOptions["setObjectPage"]>(),
      setOpeningBucket,
      showStalePrefixRefreshStatus: vi.fn<
        PrefixRefreshActionsOptions["showStalePrefixRefreshStatus"]
      >(() => false),
      updateVisibleBucketStatus: vi.fn<PrefixRefreshActionsOptions["updateVisibleBucketStatus"]>(),
    });

    const refresh = refreshPrefix(tab());

    expect(setOpeningBucket).toHaveBeenCalledWith(undefined);
    listing.reject(new Error("Stopped after supersession assertion."));
    await refresh;
  });
});

function tab(): BrowseTabState {
  return {
    bucket: "example-backups",
    connectionId: "connection-1" as ConnectionId,
    filterText: "",
    id: "tab-1" as TabId,
    loaded: true,
    prefix: "",
    selectedKeys: [],
  };
}
