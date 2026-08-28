import { describe, expect, it, vi } from "vitest";
import type { BucketSummary, NormalizedError, TabId } from "../../../../shared/types.js";
import type { BucketListNotice } from "../../state/bucketListStore.js";
import {
  browseTab,
  bucket,
  connectionId,
  createHarness,
  source,
  type ListBuckets,
} from "./bucketListLoadActionsTestHelpers.js";
import {
  bucketListWithVisibleBucket,
  bucketStatusBuckets,
  retainDiscoveredBucketHealth,
  visibleBucketDiscoveryFailedNotice,
} from "./bucketListState.js";

const loadingNotice: BucketListNotice = { kind: "loading", message: "Loading buckets." };
const refreshingNotice: BucketListNotice = {
  kind: "loading",
  message: "Refreshing buckets.",
  refreshing: true,
};
const normalizedError: NormalizedError = {
  category: "access-denied",
  hint: "Manually pin buckets when ListBuckets is unavailable.",
  message: "Bucket discovery was denied.",
  title: "Access denied",
};

function failingListBuckets(message: string): ListBuckets {
  return vi.fn<ListBuckets>(async () => {
    throw new Error(message);
  });
}

describe("bucketListLoadActions", () => {
  it("loads buckets with loading and success notice transitions", async () => {
    const nextBuckets = [bucket("example-backups"), bucket("logs")];
    const harness = createHarness({
      listBuckets: vi.fn<ListBuckets>(async () => nextBuckets),
    });

    await harness.actions.loadBuckets(connectionId);

    expect(harness.listBuckets).toHaveBeenCalledWith(connectionId);
    expect(harness.buckets).toBe(nextBuckets);
    expect(harness.notice).toBeUndefined();
    expect(harness.noticeUpdates).toEqual([loadingNotice, undefined]);
  });

  it("retains known discovered-bucket health across bucket refreshes", async () => {
    const providerOffline: NormalizedError = {
      category: "network",
      hint: "Check the network connection.",
      message: "The provider is offline.",
      title: "Provider offline",
    };
    const harness = createHarness({
      buckets: [bucket("healthy"), bucket("offline", { error: providerOffline, status: "error" })],
      listBuckets: vi.fn<ListBuckets>(async () => [
        bucket("healthy", { status: "unverified" }),
        bucket("offline", { status: "unverified" }),
        bucket("new", { status: "unverified" }),
        bucket("manual", { manuallyPinned: true, status: "verified" }),
      ]),
    });

    await harness.actions.loadBuckets(connectionId, { preserveOnError: true });

    expect(harness.buckets).toEqual([
      bucket("healthy"),
      bucket("offline", { error: providerOffline, status: "error" }),
      bucket("new", { status: "unverified" }),
      bucket("manual", { manuallyPinned: true, status: "verified" }),
    ]);
  });

  it("clears discovered buckets after ordinary discovery failures", async () => {
    const harness = createHarness({
      buckets: [bucket("existing")],
      listBuckets: failingListBuckets("ListBuckets is disabled."),
    });

    await harness.actions.loadBuckets(connectionId);

    expect(harness.buckets).toEqual([]);
    expect(harness.notice).toEqual({
      kind: "error",
      message: "ListBuckets is disabled.",
      title: "Bucket discovery failed",
    });
  });

  it("preserves discovered buckets after refresh failures", async () => {
    const existing = [bucket("existing")];
    const harness = createHarness({
      buckets: existing,
      listBuckets: failingListBuckets("Bucket discovery denied."),
    });

    await harness.actions.loadBuckets(connectionId, { preserveOnError: true });

    expect(harness.buckets).toBe(existing);
    expect(harness.notice).toEqual({
      kind: "error",
      message: "Bucket discovery denied.",
      title: "Bucket refresh failed",
    });
    expect(harness.noticeUpdates[0]).toEqual(refreshingNotice);
  });

  it("ignores superseded bucket list responses without clearing the current loading notice", async () => {
    const harness = createHarness({
      listBuckets: vi.fn<ListBuckets>(async () => [bucket("stale")]),
      isCurrentBucketListRequest: () => false,
    });

    await harness.actions.loadBuckets(connectionId);

    expect(harness.buckets).toEqual([]);
    expect(harness.notice).toEqual(loadingNotice);
    expect(harness.noticeUpdates).toEqual([loadingNotice]);
  });

  it.each([
    {
      case: "ignores bucket list responses",
      buckets: [] as BucketSummary[],
      listBuckets: (): ListBuckets => vi.fn<ListBuckets>(async () => [bucket("stale")]),
      options: { source: source() },
      expectedBuckets: [] as BucketSummary[],
      expectedNoticeUpdates: [loadingNotice, undefined],
    },
    {
      case: "does not surface bucket list failures",
      buckets: [bucket("existing")],
      listBuckets: (): ListBuckets => failingListBuckets("Bucket discovery denied."),
      options: { source: source(), preserveOnError: true },
      expectedBuckets: [bucket("existing")],
      expectedNoticeUpdates: [refreshingNotice, undefined],
    },
  ])("$case after the expected source changes", async (row) => {
    const harness = createHarness({
      activeTab: browseTab({ id: "tab-other" as TabId }),
      buckets: row.buckets,
      listBuckets: row.listBuckets(),
    });

    await harness.actions.loadBuckets(connectionId, row.options);

    expect(harness.buckets).toEqual(row.expectedBuckets);
    expect(harness.notice).toBeUndefined();
    expect(harness.noticeUpdates).toEqual(row.expectedNoticeUpdates);
  });

  it("does not add visible fallback buckets after the expected source changes", async () => {
    const harness = createHarness({
      activeTab: browseTab({ id: "tab-other" as TabId }),
      buckets: [bucket("existing")],
      listBuckets: failingListBuckets("Bucket discovery denied."),
    });

    await harness.actions.loadBucketsWithVisibleBucket(connectionId, "manual-bucket", "error", {
      showErrorNotice: true,
      source: source(),
    });

    expect(harness.buckets).toEqual([bucket("existing")]);
    expect(harness.notice).toBeUndefined();
    expect(harness.noticeUpdates).toEqual([loadingNotice, undefined]);
  });

  it("invalidates bucket list requests and clears notices", () => {
    const harness = createHarness({
      notice: { kind: "error", message: "ListBuckets is disabled." },
    });

    harness.actions.invalidateBucketListRequest();

    expect(harness.invalidateBucketListRequest).toHaveBeenCalledTimes(1);
    expect(harness.notice).toBeUndefined();
  });

  it("loads bucket lists with a guaranteed visible bucket", async () => {
    const harness = createHarness({
      listBuckets: vi.fn<ListBuckets>(async () => [bucket("example-backups")]),
    });

    await harness.actions.loadBucketsWithVisibleBucket(connectionId, "manual-bucket", "unverified");

    expect(harness.buckets).toEqual([
      bucket("example-backups"),
      {
        name: "manual-bucket",
        status: "unverified",
        manuallyPinned: true,
      },
    ]);
    expect(harness.notice).toBeUndefined();
  });

  it("does not downgrade a visible bucket verified while discovery is pending", async () => {
    const harness = createHarness({
      buckets: [bucket("example-backups")],
      listBuckets: vi.fn<ListBuckets>(async () => [
        bucket("example-backups", { status: "unverified" }),
      ]),
    });

    await harness.actions.loadBucketsWithVisibleBucket(
      connectionId,
      "example-backups",
      "unverified",
    );

    expect(harness.buckets).toEqual([bucket("example-backups")]);
  });

  it("falls back to the visible bucket when visible-bucket discovery fails", async () => {
    const harness = createHarness({
      buckets: [bucket("existing")],
      listBuckets: failingListBuckets("Bucket discovery denied."),
    });

    await harness.actions.loadBucketsWithVisibleBucket(connectionId, "manual-bucket", "error", {
      showErrorNotice: true,
    });

    expect(harness.buckets).toEqual([
      bucket("existing"),
      {
        name: "manual-bucket",
        status: "error",
        manuallyPinned: true,
      },
    ]);
    expect(harness.notice).toEqual({
      kind: "error",
      message: "Bucket discovery denied.",
      title: "Bucket discovery failed",
    });
  });
});

describe("bucketListState", () => {
  it("builds visible-bucket fallback lists and optional notices", () => {
    expect(bucketListWithVisibleBucket([], "example-backups", "unverified")).toEqual([
      {
        manuallyPinned: true,
        name: "example-backups",
        status: "unverified",
      },
    ]);
    expect(
      bucketListWithVisibleBucket([bucket("example-backups")], "example-backups", "error"),
    ).toEqual([
      {
        manuallyPinned: false,
        name: "example-backups",
        status: "verified",
      },
    ]);

    expect(visibleBucketDiscoveryFailedNotice(normalizedError)).toBeUndefined();
    expect(visibleBucketDiscoveryFailedNotice(normalizedError, true)).toEqual({
      kind: "error",
      message: "Bucket discovery was denied.",
      recovery: "Manually pin buckets when ListBuckets is unavailable.",
      title: "Bucket discovery failed",
    });
  });

  it("adds and updates visible bucket status entries", () => {
    expect(bucketStatusBuckets([], "example-backups", "verified")).toEqual([
      {
        error: undefined,
        manuallyPinned: true,
        name: "example-backups",
        status: "verified",
      },
    ]);
    expect(
      bucketStatusBuckets([bucket("example-backups")], "example-backups", "error", normalizedError),
    ).toEqual([
      {
        error: normalizedError,
        manuallyPinned: false,
        name: "example-backups",
        status: "error",
      },
    ]);
    expect(
      bucketStatusBuckets(
        [bucket("example-backups", { error: normalizedError, status: "error" })],
        "example-backups",
        "verified",
      ),
    ).toEqual([
      {
        error: undefined,
        manuallyPinned: false,
        name: "example-backups",
        status: "verified",
      },
    ]);
  });

  it("keeps fresh discovery identity when there is no bucket-scoped health to retain", () => {
    const discovered = [bucket("new", { status: "unverified" })];

    expect(retainDiscoveredBucketHealth(discovered, [])).toBe(discovered);
    expect(
      retainDiscoveredBucketHealth(discovered, [bucket("new", { status: "unverified" })]),
    ).toBe(discovered);
  });
});
