import { describe, expect, it, vi } from "vitest";
import type { RegionRetryOptions } from "./prefixPageListTypes.js";
import { createHarness, objectPage } from "./prefixPrefetchRunnerTestHelpers.js";
import { tab } from "./prefixPrefetchRunnerTestFixtures.js";

describe("prefix prefetch runner guards", () => {
  it("does not prefetch without an active prefetched tab and continuation", async () => {
    const noActiveTab = createHarness({ activeTab: undefined });
    const noContinuation = createHarness({ page: objectPage({ continuationToken: undefined }) });
    const loadingPage = createHarness({ page: objectPage({ loading: true }) });

    await noActiveTab.actions.prefetchNextPage();
    await noContinuation.actions.prefetchNextPage();
    await loadingPage.actions.prefetchNextPage();

    expect(noActiveTab.listPrefix).not.toHaveBeenCalled();
    expect(noContinuation.listPrefix).not.toHaveBeenCalled();
    expect(loadingPage.listPrefix).not.toHaveBeenCalled();
  });

  it("does not prefetch without a connection or bucket on the active tab", async () => {
    const noConnection = createHarness({ activeTab: tab({ connectionId: undefined }) });
    const noBucket = createHarness({ activeTab: tab({ bucket: undefined }) });

    await noConnection.actions.prefetchNextPage();
    await noBucket.actions.prefetchNextPage();

    expect(noConnection.listPrefix).not.toHaveBeenCalled();
    expect(noConnection.beginPageListRequest).not.toHaveBeenCalled();
    expect(noBucket.listPrefix).not.toHaveBeenCalled();
    expect(noBucket.beginPageListRequest).not.toHaveBeenCalled();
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
