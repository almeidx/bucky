import type { BucketSummary } from "../../../../shared/types.js";
import { isLocalPinnedBucketRemoval } from "../dialogs/dialogHelpers.js";

export type BucketContextMenuItem =
  | { id: "open"; label: "Open Bucket" }
  | { id: "open-new-tab"; label: "Open in New Tab" }
  | { id: "copy-name"; label: "Copy Bucket Name" }
  | { id: "delete-provider"; label: "Delete Bucket" }
  | { id: "remove-pinned"; label: "Remove Pinned Bucket" };

export interface BucketContextMenuGroup {
  id: "navigation" | "clipboard" | "removal";
  items: readonly BucketContextMenuItem[];
}

export interface BucketContextMenuModel {
  bucketName: string;
  groups: readonly BucketContextMenuGroup[];
}

export function buildBucketContextMenuModel(bucket: BucketSummary): BucketContextMenuModel {
  const localPinnedRemoval = isLocalPinnedBucketRemoval(bucket);
  return {
    bucketName: bucket.name,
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
        items: [
          localPinnedRemoval
            ? { id: "remove-pinned", label: "Remove Pinned Bucket" }
            : { id: "delete-provider", label: "Delete Bucket" },
        ],
      },
    ],
  };
}
