import { describe, expect, it, vi } from "vitest";
import { createHarness } from "./prefixPrefetchRunnerHarness.js";
import {
  existingRow,
  listResult,
  nextRow,
  objectPage,
  tab,
} from "./prefixPrefetchRunnerTestFixtures.js";
import type { ListPrefix } from "./prefixPrefetchRunnerTestTypes.js";

describe("prefixPrefetchRunnerHarness", () => {
  it("keeps harness shape and default page stable", () => {
    const harness = createHarness();

    expect(Object.keys(harness).sort()).toEqual([
      "actions",
      "beginPageListRequest",
      "cancelState",
      "finishPageListRequest",
      "listPrefix",
      "openRowSoftCeilingDialog",
      "page",
      "setCanceledPageList",
      "setPrefetchContinuation",
      "updateVisibleBucketStatus",
    ]);
    expect(harness.page).toEqual(objectPage());
  });

  it("uses default request wiring from the active tab and page continuation", async () => {
    const harness = createHarness();

    await harness.actions.prefetchNextPage();

    expect(harness.beginPageListRequest).toHaveBeenCalledWith("prefetch");
    expect(harness.listPrefix).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: "example-backups",
        continuationToken: "page-2",
        prefix: "logs/",
        requestId: "prefetch-1",
      }),
    );
  });

  it("merges active tab and API overrides with defaults", async () => {
    const listPrefix = vi.fn<ListPrefix>(async () => listResult({ bucket: "archive-bucket" }));
    const harness = createHarness({
      activeTab: tab({ bucket: "archive-bucket", prefix: "archive/" }),
      listPrefix,
    });

    await harness.actions.prefetchNextPage();

    expect(listPrefix).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: "archive-bucket",
        prefix: "archive/",
      }),
    );
    expect(harness.updateVisibleBucketStatus).toHaveBeenCalledWith("archive-bucket", "verified");
  });

  it("exposes live page state through the getter", () => {
    const harness = createHarness({
      listPrefix: vi.fn<ListPrefix>(async () =>
        listResult({
          continuationToken: "page-3",
          isTruncated: true,
          statusMessage: "Loaded more rows.",
        }),
      ),
    });

    return harness.actions.prefetchNextPage().then(() => {
      expect(harness.page).toEqual({
        rows: [existingRow, nextRow],
        continuationToken: "page-3",
        isTruncated: true,
        loading: false,
        status: "Loaded more rows.",
        fullyLoaded: false,
      });
    });
  });

  it("preserves an explicitly undefined active tab override", async () => {
    const harness = createHarness({ activeTab: undefined });

    await harness.actions.prefetchNextPage();

    expect(harness.beginPageListRequest).not.toHaveBeenCalled();
    expect(harness.listPrefix).not.toHaveBeenCalled();
    expect(harness.page).toEqual(objectPage());
  });

  it("respects initial page overrides", () => {
    const page = objectPage({
      isTruncated: false,
      status: "Loaded archive.",
    });
    const harness = createHarness({ page });

    expect(harness.page).toEqual(page);
  });
});
