import { describe, expect, it, vi } from "vitest";
import type { NormalizedError } from "../../../../shared/types.js";
import type { RegionRetryOptions } from "./prefixPageListTypes.js";
import {
  connectionId,
  createHarness,
  createRefreshHarness,
  existingRow,
  listResult,
  nextRow,
  objectPage,
  tab,
  type ListPrefix,
} from "./prefixRunnerTestHarness.js";
import type { PrefixRefreshActionsOptions } from "./prefixRefreshTypes.js";

type HarnessOptions = Parameters<typeof createHarness>[0];

describe("prefix prefetch runner guards", () => {
  it.each<{ name: string; harnessOptions: HarnessOptions }>([
    { name: "without an active tab", harnessOptions: { activeTab: undefined } },
    {
      name: "without a continuation token",
      harnessOptions: { page: objectPage({ continuationToken: undefined }) },
    },
    {
      name: "while the page is already loading",
      harnessOptions: { page: objectPage({ loading: true }) },
    },
    {
      name: "without a connection on the active tab",
      harnessOptions: { activeTab: tab({ connectionId: undefined }) },
    },
    {
      name: "without a bucket on the active tab",
      harnessOptions: { activeTab: tab({ bucket: undefined }) },
    },
  ])("does not prefetch $name", async ({ harnessOptions }) => {
    const harness = createHarness(harnessOptions);

    await harness.actions.prefetchNextPage();

    expect(harness.listPrefix).not.toHaveBeenCalled();
    expect(harness.beginPageListRequest).not.toHaveBeenCalled();
  });

  it("does not duplicate active continuation prefetches", async () => {
    const harness = createHarness({
      isPrefetchContinuationActive: (continuationToken) => continuationToken === "page-2",
    });

    await harness.actions.prefetchNextPage();

    expect(harness.listPrefix).not.toHaveBeenCalled();
    expect(harness.beginPageListRequest).not.toHaveBeenCalled();
    expect(harness.setPrefetchContinuation).not.toHaveBeenCalled();
  });

  it("opens the row soft-ceiling dialog before starting requests", async () => {
    const harness = createHarness({
      isRowSoftCeilingReached: () => true,
    });

    await harness.actions.prefetchNextPage();

    expect(harness.openRowSoftCeilingDialog).toHaveBeenCalledWith(1);
    expect(harness.listPrefix).not.toHaveBeenCalled();
    expect(harness.beginPageListRequest).not.toHaveBeenCalled();
    expect(harness.setPrefetchContinuation).not.toHaveBeenCalled();
    expect(harness.finishPageListRequest).not.toHaveBeenCalled();
  });

  it("cleans up when the prefix context is stale before loading", async () => {
    const showStalePrefixRefreshStatus = vi.fn<(options: RegionRetryOptions) => boolean>(
      () => true,
    );
    const harness = createHarness({
      showStalePrefixRefreshStatus,
    });

    await harness.actions.prefetchNextPage();

    expect(showStalePrefixRefreshStatus).toHaveBeenCalledWith({
      source: {
        tabId: "tab-1",
        connectionId: "connection-1",
        bucket: "example-backups",
        prefix: "logs/",
      },
    });
    expect(harness.listPrefix).not.toHaveBeenCalled();
    expect(harness.setPrefetchContinuation).toHaveBeenNthCalledWith(1, "page-2");
    expect(harness.setPrefetchContinuation).toHaveBeenLastCalledWith(undefined);
    expect(harness.finishPageListRequest).toHaveBeenCalledWith(harness.cancelState);
    expect(harness.page).toEqual(objectPage());
  });
});

describe("prefix prefetch runner responses", () => {
  it("loads and merges the next page while marking the bucket verified", async () => {
    const harness = createHarness({
      listPrefix: vi.fn<ListPrefix>(async () => listResult()),
    });

    await harness.actions.prefetchNextPage();

    expect(harness.setPrefetchContinuation).toHaveBeenNthCalledWith(1, "page-2");
    expect(harness.beginPageListRequest).toHaveBeenCalledWith("prefetch");
    expect(harness.listPrefix).toHaveBeenCalledWith({
      connectionId,
      bucket: "example-backups",
      prefix: "logs/",
      continuationToken: "page-2",
      requestId: "prefetch-1",
    });
    expect(harness.page).toEqual({
      rows: [existingRow, nextRow],
      continuationToken: undefined,
      continuationMessage: undefined,
      continuationStatus: undefined,
      isTruncated: false,
      loading: false,
      status: "Loaded 2 rows. End of prefix.",
      fullyLoaded: true,
    });
    expect(harness.updateVisibleBucketStatus).toHaveBeenCalledWith("example-backups", "verified");
    expect(harness.setPrefetchContinuation).toHaveBeenLastCalledWith(undefined);
    expect(harness.finishPageListRequest).toHaveBeenCalledWith(harness.cancelState);
  });

  it.each<{ name: string; listPrefix: ListPrefix }>([
    {
      name: "responses",
      listPrefix: vi.fn<ListPrefix>(async () => listResult()),
    },
    {
      name: "failures",
      listPrefix: vi.fn<ListPrefix>(async () => {
        throw new Error("Request canceled late.");
      }),
    },
  ])("reports canceled prefetch $name without appending rows", async ({ listPrefix }) => {
    const harness = createHarness({
      cancelState: { requestId: "prefetch-1", kind: "prefetch", canceled: true },
      listPrefix,
    });

    await harness.actions.prefetchNextPage();

    expect(harness.setCanceledPageList).toHaveBeenCalledWith(harness.cancelState);
    expect(harness.updateVisibleBucketStatus).not.toHaveBeenCalled();
    expect(harness.page).toEqual({
      ...objectPage(),
      loading: true,
      status: "Loading next page.",
    });
  });

  it("ignores superseded prefetch responses while still cleaning up", async () => {
    const harness = createHarness({
      isCurrentPageListRequest: () => false,
      listPrefix: vi.fn<ListPrefix>(async () => listResult()),
    });

    await harness.actions.prefetchNextPage();

    expect(harness.updateVisibleBucketStatus).not.toHaveBeenCalled();
    expect(harness.openRowSoftCeilingDialog).not.toHaveBeenCalled();
    expect(harness.page).toEqual({
      ...objectPage(),
      loading: true,
      status: "Loading next page.",
    });
    expect(harness.setPrefetchContinuation).toHaveBeenLastCalledWith(undefined);
    expect(harness.finishPageListRequest).toHaveBeenCalledWith(harness.cancelState);
  });

  it("opens the row soft-ceiling dialog after merged rows reach the ceiling", async () => {
    const harness = createHarness({
      isRowSoftCeilingReached: (loadedCount) => loadedCount === 2,
      listPrefix: vi.fn<ListPrefix>(async () =>
        listResult({
          continuationToken: "page-3",
          isTruncated: true,
          statusMessage: "More rows available.",
        }),
      ),
    });

    await harness.actions.prefetchNextPage();

    expect(harness.page).toEqual({
      rows: [existingRow, nextRow],
      continuationToken: "page-3",
      continuationMessage: "Loaded 2 rows; row soft ceiling reached.",
      continuationStatus: "row-ceiling",
      isTruncated: true,
      loading: false,
      status: "Loaded 2 rows; row soft ceiling reached.",
      fullyLoaded: false,
    });
    expect(harness.updateVisibleBucketStatus).toHaveBeenCalledWith("example-backups", "verified");
    expect(harness.openRowSoftCeilingDialog).toHaveBeenCalledWith(2);
  });

  it("marks the bucket erroring and clears page loading after prefetch failures", async () => {
    const error: NormalizedError = {
      category: "network",
      title: "Provider offline",
      message: "The provider is offline.",
      hint: "Check the endpoint.",
    };
    const harness = createHarness({
      listPrefix: vi.fn<ListPrefix>(async () => {
        throw error;
      }),
    });

    await harness.actions.prefetchNextPage();

    expect(harness.updateVisibleBucketStatus).toHaveBeenCalledWith(
      "example-backups",
      "error",
      error,
    );
    expect(harness.page).toEqual({
      ...objectPage(),
      continuationMessage: "Couldn't load more objects: The provider is offline.",
      continuationStatus: "failed",
      loading: false,
      status: "Couldn't load more objects: The provider is offline.",
    });
  });
});

describe("prefix refresh supersession", () => {
  it("clears a bucket pending marker before starting a refresh request", async () => {
    const listing = Promise.withResolvers<never>();
    const harness = createRefreshHarness({
      listPrefix: vi.fn<PrefixRefreshActionsOptions["api"]["listPrefix"]>(() => listing.promise),
    });

    const refresh = harness.refreshPrefix(tab());

    expect(harness.setOpeningBucket).toHaveBeenCalledWith(undefined);
    listing.reject(new Error("Stopped after supersession assertion."));
    await refresh;
  });
});
