import { describe, expect, it, vi } from "vitest";
import type { NormalizedError } from "../../../../shared/types.js";
import {
  connectionId,
  createHarness,
  existingRow,
  listResult,
  nextRow,
  objectPage,
  type ListPrefix,
} from "./prefixPrefetchRunnerTestHelpers.js";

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
      isTruncated: false,
      loading: false,
      status: "End of prefix.",
      fullyLoaded: true,
    });
    expect(harness.updateVisibleBucketStatus).toHaveBeenCalledWith("example-backups", "verified");
    expect(harness.setPrefetchContinuation).toHaveBeenLastCalledWith(undefined);
    expect(harness.finishPageListRequest).toHaveBeenCalledWith(harness.cancelState);
  });

  it("reports canceled prefetch responses without appending rows", async () => {
    const harness = createHarness({
      cancelState: { requestId: "prefetch-1", kind: "prefetch", canceled: true },
      listPrefix: vi.fn<ListPrefix>(async () => listResult()),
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

  it("leaves page loading when a canceled prefetch fails", async () => {
    const error = new Error("Request canceled late.");
    const harness = createHarness({
      cancelState: { requestId: "prefetch-1", kind: "prefetch", canceled: true },
      listPrefix: vi.fn<ListPrefix>(async () => {
        throw error;
      }),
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
      loading: false,
      status: "The provider is offline.",
    });
  });
});
