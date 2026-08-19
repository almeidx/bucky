import type { BucketListNotice } from "../../state/bucketListStore.js";

export interface SidebarBucketNoticeModel {
  kind: BucketListNotice["kind"];
  message: string;
  recovery?: string;
  refreshing: boolean;
  showRetry: boolean;
  title?: string;
}

export function buildSidebarBucketNoticeModel(
  notice: BucketListNotice | undefined,
  canRetryNotice: boolean,
): SidebarBucketNoticeModel | undefined {
  if (!notice) {
    return undefined;
  }
  return {
    kind: notice.kind,
    message: notice.message,
    recovery: notice.recovery,
    refreshing: notice.refreshing ?? false,
    showRetry: notice.kind === "error" && canRetryNotice,
    title: notice.title,
  };
}
