import type { BrowseTabState, BucketSummary } from "../../../../shared/types.js";

export interface SidebarBucketRowModel {
  active: boolean;
  errorDetail?: string;
  name: string;
  statusSummary: string;
}

export function buildSidebarBucketRowModel(
  bucket: BucketSummary,
  activeBucket: BrowseTabState["bucket"] | undefined,
): SidebarBucketRowModel {
  return {
    active: bucket.name === activeBucket,
    errorDetail: bucketErrorDetail(bucket),
    name: bucket.name,
    statusSummary: bucketStatusSummary(bucket),
  };
}

function bucketStatusSummary(bucket: BucketSummary): string {
  const parts = [bucket.manuallyPinned ? "pinned" : undefined, bucket.status, bucket.region].filter(
    Boolean,
  );
  return parts.join(" · ");
}

function bucketErrorDetail(bucket: BucketSummary): string | undefined {
  if (bucket.status !== "error") {
    return undefined;
  }
  return bucket.error?.message;
}
