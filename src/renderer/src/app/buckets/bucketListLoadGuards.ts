import { isActiveConnectionDialogSource } from "../../utils/appHelpers.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import { loadingBucketListNotice } from "./bucketListState.js";
import type { BucketListLoadActionsOptions } from "./bucketListLoadActionTypes.js";

type BucketListLoadGuardOptions = Pick<
  BucketListLoadActionsOptions,
  "bucketListRequests" | "latestActiveTab" | "setBucketListNotice"
>;

export function beginBucketListLoad(
  {
    bucketListRequests,
    setBucketListNotice,
  }: Pick<BucketListLoadGuardOptions, "bucketListRequests" | "setBucketListNotice">,
  refreshing = false,
): number {
  const requestId = bucketListRequests.beginBucketListRequest();
  setBucketListNotice(loadingBucketListNotice(refreshing));
  return requestId;
}

export function isCurrentBucketListLoad(
  { bucketListRequests, latestActiveTab, setBucketListNotice }: BucketListLoadGuardOptions,
  requestId: number,
  source: ConnectionDialogSource | undefined,
): boolean {
  if (!bucketListRequests.isCurrentBucketListRequest(requestId)) {
    return false;
  }
  if (source && !isActiveConnectionDialogSource(latestActiveTab(), source)) {
    setBucketListNotice(undefined);
    return false;
  }
  return true;
}
