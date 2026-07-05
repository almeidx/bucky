import type { BucketSummary } from "../../../../shared/types.js";
import { isLocalPinnedBucketRemoval } from "../dialogs/dialogHelpers.js";

export type BucketContextMenuItem =
  | { id: "open"; label: "Open Bucket" }
  | { id: "open-new-tab"; label: "Open in New Tab" }
  | { id: "copy-name"; label: "Copy Bucket Name" }
  | { id: "delete"; label: "Delete Bucket" | "Remove Pinned Bucket" };

export interface BucketContextMenuModel {
  items: readonly BucketContextMenuItem[];
}

export function buildBucketContextMenuModel(bucket: BucketSummary): BucketContextMenuModel {
  return {
    items: [
      { id: "open", label: "Open Bucket" },
      { id: "open-new-tab", label: "Open in New Tab" },
      { id: "copy-name", label: "Copy Bucket Name" },
      {
        id: "delete",
        label: isLocalPinnedBucketRemoval(bucket) ? "Remove Pinned Bucket" : "Delete Bucket",
      },
    ],
  };
}
