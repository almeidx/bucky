import { describe, expect, it } from "vitest";
import type { BucketSummary } from "../../../../shared/types.js";
import { buildBucketContextMenuModel } from "./bucketContextMenuModel.js";

describe("bucketContextMenuModel", () => {
  it("builds bucket action items in stable order", () => {
    expect(buildBucketContextMenuModel(bucket()).items).toEqual([
      { id: "open", label: "Open Bucket" },
      { id: "open-new-tab", label: "Open in New Tab" },
      { id: "copy-name", label: "Copy Bucket Name" },
      { id: "delete-provider", label: "Delete Bucket" },
    ]);
  });

  it("labels local pinned-bucket removal separately from remote delete", () => {
    expect(
      buildBucketContextMenuModel(
        bucket({ manuallyPinned: true, name: "manual-archive", status: "unverified" }),
      ).items.at(-1),
    ).toEqual({ id: "remove-pinned", label: "Remove Pinned Bucket" });
    expect(
      buildBucketContextMenuModel(
        bucket({ manuallyPinned: true, name: "verified-manual", status: "verified" }),
      ).items.at(-1),
    ).toEqual({ id: "delete-provider", label: "Delete Bucket" });
  });
});

function bucket(patch: Partial<BucketSummary> = {}): BucketSummary {
  return {
    manuallyPinned: false,
    name: "example-backups",
    status: "verified",
    ...patch,
  };
}
