import type { BucketListNotice } from "../../state/bucketListStore.js";

export interface SidebarBucketNoticeModel {
  ariaLive: "assertive" | "polite";
  className: string;
  kind: BucketListNotice["kind"];
  message: string;
  role: "alert" | "status";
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
    ariaLive: notice.kind === "error" ? "assertive" : "polite",
    className: `bucket-status ${notice.kind}`,
    kind: notice.kind,
    message: notice.message,
    role: notice.kind === "error" ? "alert" : "status",
    showRetry: notice.kind === "error" && canRetryNotice,
    title: notice.title,
  };
}
