import type { BrowseTabState, BucketSummary } from "../../../../shared/types.js";

export interface SidebarBucketRowModel {
  active: boolean;
  name: string;
  opening?: boolean;
  statusSummary: string;
}

export function buildSidebarBucketRowModel(
  bucket: BucketSummary,
  activeBucket: BrowseTabState["bucket"] | undefined,
  openingBucket: string | undefined,
): SidebarBucketRowModel {
  return {
    active: bucket.name === activeBucket,
    name: bucket.name,
    opening: bucket.name === openingBucket,
    statusSummary: bucketStatusSummary(bucket),
  };
}

function bucketStatusSummary(bucket: BucketSummary): string {
  const parts = [bucket.manuallyPinned ? "pinned" : undefined, bucket.region].filter(Boolean);
  return parts.join(" · ");
}
