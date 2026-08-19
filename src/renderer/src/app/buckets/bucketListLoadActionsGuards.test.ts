import { describe, expect, it, vi } from "vitest";
import type { TabId } from "../../../../shared/types.js";
import {
  browseTab,
  bucket,
  connectionId,
  createHarness,
  source,
  type ListBuckets,
} from "./bucketListLoadActionsTestHelpers.js";

describe("bucketListLoadActions guards", () => {
  it("ignores superseded bucket list responses without clearing the current loading notice", async () => {
    const harness = createHarness({
      listBuckets: vi.fn<ListBuckets>(async () => [bucket("stale")]),
      isCurrentBucketListRequest: () => false,
    });

    await harness.actions.loadBuckets(connectionId);

    expect(harness.buckets).toEqual([]);
    expect(harness.notice).toEqual({ kind: "loading", message: "Loading buckets." });
    expect(harness.noticeUpdates).toEqual([{ kind: "loading", message: "Loading buckets." }]);
  });

  it("ignores bucket list responses after the expected source changes", async () => {
    const harness = createHarness({
      activeTab: browseTab({ id: "tab-other" as TabId }),
      listBuckets: vi.fn<ListBuckets>(async () => [bucket("stale")]),
    });

    await harness.actions.loadBuckets(connectionId, { source: source() });

    expect(harness.buckets).toEqual([]);
    expect(harness.notice).toBeUndefined();
    expect(harness.noticeUpdates).toEqual([
      { kind: "loading", message: "Loading buckets." },
      undefined,
    ]);
  });

  it("does not surface bucket list failures after the expected source changes", async () => {
    const harness = createHarness({
      activeTab: browseTab({ id: "tab-other" as TabId }),
      buckets: [bucket("existing")],
      listBuckets: vi.fn<ListBuckets>(async () => {
        throw new Error("Bucket discovery denied.");
      }),
    });

    await harness.actions.loadBuckets(connectionId, { source: source(), preserveOnError: true });

    expect(harness.buckets).toEqual([bucket("existing")]);
    expect(harness.notice).toBeUndefined();
    expect(harness.noticeUpdates).toEqual([
      { kind: "loading", message: "Refreshing buckets.", refreshing: true },
      undefined,
    ]);
  });

  it("does not add visible fallback buckets after the expected source changes", async () => {
    const harness = createHarness({
      activeTab: browseTab({ id: "tab-other" as TabId }),
      buckets: [bucket("existing")],
      listBuckets: vi.fn<ListBuckets>(async () => {
        throw new Error("Bucket discovery denied.");
      }),
    });

    await harness.actions.loadBucketsWithVisibleBucket(connectionId, "manual-bucket", "error", {
      showErrorNotice: true,
      source: source(),
    });

    expect(harness.buckets).toEqual([bucket("existing")]);
    expect(harness.notice).toBeUndefined();
    expect(harness.noticeUpdates).toEqual([
      { kind: "loading", message: "Loading buckets." },
      undefined,
    ]);
  });

  it("invalidates bucket list requests and clears notices", () => {
    const harness = createHarness({
      notice: { kind: "error", message: "ListBuckets is disabled." },
    });

    harness.actions.invalidateBucketListRequest();

    expect(harness.invalidateBucketListRequest).toHaveBeenCalledTimes(1);
    expect(harness.notice).toBeUndefined();
  });
});
