import { describe, expect, it } from "vitest";
import type { BucketSummary } from "../../../../shared/types.js";
import { buildSidebarBucketSectionModel } from "./sidebarBucketSectionModel.js";

describe("sidebarBucketSectionModel", () => {
  it("builds numeric bucket count labels and active row state", () => {
    expect(
      buildSidebarBucketSectionModel({
        activeBucket: "logs",
        buckets: [bucket("example-backups"), bucket("logs")],
        canRetryNotice: false,
      }),
    ).toEqual({
      announceCount: true,
      countLabel: "2",
      notice: undefined,
      refreshing: false,
      rows: [
        {
          active: false,
          errorDetail: undefined,
          name: "example-backups",
          opening: false,
          statusSummary: "",
        },
        {
          active: true,
          errorDetail: undefined,
          name: "logs",
          opening: false,
          statusSummary: "",
        },
      ],
      showEmpty: false,
    });
    expect(
      buildSidebarBucketSectionModel({ buckets: [bucket("logs")], canRetryNotice: false })
        .countLabel,
    ).toBe("1");
    expect(buildSidebarBucketSectionModel({ buckets: [], canRetryNotice: false }).countLabel).toBe(
      "0",
    );
  });

  it("marks only the matching bucket as opening", () => {
    expect(
      buildSidebarBucketSectionModel({
        buckets: [bucket("logs"), bucket("reports")],
        canRetryNotice: false,
        openingBucket: "reports",
      }).rows,
    ).toEqual([
      expect.objectContaining({ name: "logs", opening: false }),
      expect.objectContaining({ name: "reports", opening: true }),
    ]);
  });

  it("keeps only supporting pinned and region context outside the status badge", () => {
    expect(
      buildSidebarBucketSectionModel({
        buckets: [
          bucket("manual-archive", {
            manuallyPinned: true,
            region: "us-west-2",
            status: "unverified",
          }),
        ],
        canRetryNotice: false,
      }).rows[0]?.statusSummary,
    ).toBe("pinned · us-west-2");
  });

  it("selects error detail only for error buckets", () => {
    expect(
      buildSidebarBucketSectionModel({
        buckets: [
          bucket("blocked-data", {
            error: {
              category: "access-denied",
              hint: "Check bucket permissions.",
              message: "Access denied while validating bucket.",
              title: "Access denied",
            },
            status: "error",
          }),
        ],
        canRetryNotice: false,
      }).rows[0],
    ).toMatchObject({
      errorDetail: "Access denied while validating bucket.",
      statusSummary: "",
    });
    expect(
      buildSidebarBucketSectionModel({
        buckets: [
          bucket("manual-archive", {
            error: {
              category: "access-denied",
              hint: "Check bucket permissions.",
              message: "Hidden while not error.",
              title: "Access denied",
            },
            status: "unverified",
          }),
        ],
        canRetryNotice: false,
      }).rows[0]?.errorDetail,
    ).toBeUndefined();
  });

  it("builds loading and error notice presentation state", () => {
    const initialLoading = buildSidebarBucketSectionModel({
      buckets: [],
      bucketListNotice: { kind: "loading", message: "Loading buckets." },
      canRetryNotice: true,
    });
    expect(initialLoading).toMatchObject({
      announceCount: false,
      countLabel: undefined,
      refreshing: false,
      showEmpty: false,
    });
    expect(initialLoading.notice).toEqual({
      kind: "loading",
      message: "Loading buckets.",
      recovery: undefined,
      refreshing: false,
      showRetry: false,
      title: undefined,
    });
    expect(
      buildSidebarBucketSectionModel({
        buckets: [bucket("existing")],
        bucketListNotice: {
          kind: "loading",
          message: "Refreshing buckets.",
          refreshing: true,
        },
        canRetryNotice: true,
      }),
    ).toMatchObject({
      countLabel: "1",
      notice: { message: "Refreshing buckets; current results remain available." },
      refreshing: true,
      showEmpty: false,
    });
    expect(
      buildSidebarBucketSectionModel({
        buckets: [],
        bucketListNotice: {
          kind: "error",
          message: "Bucket discovery denied.",
          title: "Bucket discovery failed",
        },
        canRetryNotice: true,
      }).notice,
    ).toEqual({
      kind: "error",
      message: "Bucket discovery denied.",
      recovery: undefined,
      refreshing: false,
      showRetry: true,
      title: "Bucket discovery failed",
    });
  });

  it("shows an empty state only for a settled active connection", () => {
    expect(buildSidebarBucketSectionModel({ buckets: [], canRetryNotice: true })).toMatchObject({
      announceCount: true,
      countLabel: "0",
      showEmpty: true,
    });
    expect(buildSidebarBucketSectionModel({ buckets: [], canRetryNotice: false })).toMatchObject({
      showEmpty: false,
    });
  });
});

function bucket(name: string, patch: Partial<BucketSummary> = {}): BucketSummary {
  return {
    manuallyPinned: false,
    name,
    status: "verified",
    ...patch,
  };
}
