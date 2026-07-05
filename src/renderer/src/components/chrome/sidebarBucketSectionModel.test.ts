import { describe, expect, it } from "vitest";
import type { BucketSummary } from "../../../../shared/types.js";
import { buildSidebarBucketSectionModel } from "./sidebarBucketSectionModel.js";

describe("sidebarBucketSectionModel", () => {
  it("builds bucket count labels and active row state", () => {
    expect(
      buildSidebarBucketSectionModel({
        activeBucket: "logs",
        buckets: [bucket("example-backups"), bucket("logs")],
        canRetryNotice: false,
      }),
    ).toEqual({
      countLabel: "2 buckets",
      notice: undefined,
      rows: [
        {
          active: false,
          errorDetail: undefined,
          name: "example-backups",
          statusSummary: "verified",
        },
        {
          active: true,
          errorDetail: undefined,
          name: "logs",
          statusSummary: "verified",
        },
      ],
    });
    expect(
      buildSidebarBucketSectionModel({ buckets: [bucket("logs")], canRetryNotice: false })
        .countLabel,
    ).toBe("1 bucket");
    expect(buildSidebarBucketSectionModel({ buckets: [], canRetryNotice: false }).countLabel).toBe(
      "0 buckets",
    );
  });

  it("preserves pinned status and region summary ordering", () => {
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
    ).toBe("pinned · unverified · us-west-2");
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
      statusSummary: "error",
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
    expect(
      buildSidebarBucketSectionModel({
        buckets: [],
        bucketListNotice: { kind: "loading", message: "Loading buckets." },
        canRetryNotice: true,
      }).notice,
    ).toEqual({
      ariaLive: "polite",
      className: "bucket-status loading",
      kind: "loading",
      message: "Loading buckets.",
      role: "status",
      showRetry: false,
      title: undefined,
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
      ariaLive: "assertive",
      className: "bucket-status error",
      kind: "error",
      message: "Bucket discovery denied.",
      role: "alert",
      showRetry: true,
      title: "Bucket discovery failed",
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
