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
  countLabel: string;
  notice?: SidebarBucketNoticeModel;
  rows: SidebarBucketRowModel[];
}

export interface SidebarBucketSectionModelOptions {
  activeBucket?: BrowseTabState["bucket"];
  buckets: readonly BucketSummary[];
  bucketListNotice?: BucketListNotice;
  canRetryNotice: boolean;
}

export function buildSidebarBucketSectionModel({
  activeBucket,
  buckets,
  bucketListNotice,
  canRetryNotice,
}: SidebarBucketSectionModelOptions): SidebarBucketSectionModel {
  return {
    countLabel: formatBucketCount(buckets.length),
    notice: buildSidebarBucketNoticeModel(bucketListNotice, canRetryNotice),
    rows: buckets.map((bucket) => buildSidebarBucketRowModel(bucket, activeBucket)),
  };
}

function formatBucketCount(count: number): string {
  return count === 1 ? "1 bucket" : `${formatCount(count)} buckets`;
}
