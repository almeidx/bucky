import { formatCount } from "../../../../shared/model.js";
import type { BrowseTabState, BucketSummary } from "../../../../shared/types.js";
import type { BucketListNotice } from "../../state/bucketListStore.js";
import {
  buildSidebarBucketNoticeModel,
  type SidebarBucketNoticeModel,
} from "./sidebarBucketNoticeModel.js";
import { buildSidebarBucketRowModel, type SidebarBucketRowModel } from "./sidebarBucketRowModel.js";

export type { SidebarBucketNoticeModel } from "./sidebarBucketNoticeModel.js";
export type { SidebarBucketRowModel } from "./sidebarBucketRowModel.js";

export interface SidebarBucketSectionModel {
  announceCount: boolean;
  countLabel?: string;
  notice?: SidebarBucketNoticeModel;
  refreshing: boolean;
  rows: SidebarBucketRowModel[];
  showEmpty: boolean;
}

export interface SidebarBucketSectionModelOptions {
  activeBucket?: BrowseTabState["bucket"];
  buckets: readonly BucketSummary[];
  bucketListNotice?: BucketListNotice;
  canRetryNotice: boolean;
  openingBucket?: string;
}

export function buildSidebarBucketSectionModel({
  activeBucket,
  buckets,
  bucketListNotice,
  canRetryNotice,
  openingBucket,
}: SidebarBucketSectionModelOptions): SidebarBucketSectionModel {
  const initialLoading = bucketListNotice?.kind === "loading" && !bucketListNotice.refreshing;
  const notice = buildSidebarBucketNoticeModel(bucketListNotice, canRetryNotice);
  return {
    announceCount: bucketListNotice === undefined,
    countLabel: initialLoading ? undefined : formatBucketCount(buckets.length),
    notice:
      notice?.refreshing && buckets.length > 0
        ? { ...notice, message: "Refreshing buckets; current results remain available." }
        : notice,
    refreshing: bucketListNotice?.kind === "loading" && bucketListNotice.refreshing === true,
    rows: buckets.map((bucket) => buildSidebarBucketRowModel(bucket, activeBucket, openingBucket)),
    showEmpty: canRetryNotice && bucketListNotice === undefined && buckets.length === 0,
  };
}

function formatBucketCount(count: number): string {
  return formatCount(count);
}
