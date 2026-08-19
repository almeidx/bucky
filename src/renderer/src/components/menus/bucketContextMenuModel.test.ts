import { describe, expect, it } from "vitest";
import type { BucketSummary } from "../../../../shared/types.js";
import { buildBucketContextMenuModel } from "./bucketContextMenuModel.js";

describe("bucketContextMenuModel", () => {
  it("builds bucket action items in stable order", () => {
    expect(buildBucketContextMenuModel(bucket())).toEqual({
      bucketName: "example-backups",
      groups: [
        {
          id: "navigation",
          items: [
            { id: "open", label: "Open Bucket" },
            { id: "open-new-tab", label: "Open in New Tab" },
          ],
        },
        {
          id: "clipboard",
          items: [{ id: "copy-name", label: "Copy Bucket Name" }],
        },
        {
          id: "removal",
          items: [{ id: "delete-provider", label: "Delete Bucket" }],
        },
      ],
    });
  });

  it("presents local pin removal separately from remote delete", () => {
    expect(
      buildBucketContextMenuModel(
        bucket({ manuallyPinned: true, name: "manual-archive", status: "unverified" }),
      )
        .groups.at(-1)
        ?.items.at(-1),
    ).toEqual({ id: "remove-pinned", label: "Remove Pinned Bucket" });
    expect(
      buildBucketContextMenuModel(
        bucket({ manuallyPinned: true, name: "verified-manual", status: "verified" }),
      )
        .groups.at(-1)
        ?.items.at(-1),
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
