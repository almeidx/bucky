import type { BucketSummary, NormalizedError } from "../../../../shared/types.js";
import type { BucketListNotice } from "../../state/bucketListStore.js";
import { bucketDiscoveryErrorMessage, normalizedProviderError } from "../state/appErrorState.js";
import { upsertVisibleBucket } from "../state/appCollectionState.js";

export function loadingBucketListNotice(refreshing = false): BucketListNotice {
  return refreshing
    ? {
        kind: "loading",
        message: "Refreshing buckets.",
        refreshing: true,
      }
    : { kind: "loading", message: "Loading buckets." };
}

export function bucketDiscoveryFailedNotice(
  error: unknown,
  preserveOnError?: boolean,
): BucketListNotice {
  const recovery = normalizedProviderError(error)?.hint;
  return {
    kind: "error",
    message: bucketDiscoveryErrorMessage(error),
    ...(recovery ? { recovery } : {}),
    title: preserveOnError ? "Bucket refresh failed" : "Bucket discovery failed",
  };
}

export function visibleBucketDiscoveryFailedNotice(
  error: unknown,
  showErrorNotice?: boolean,
): BucketListNotice | undefined {
  return showErrorNotice ? bucketDiscoveryFailedNotice(error) : undefined;
}

export function bucketDiscoveryFailureBuckets(
  current: BucketSummary[],
  preserveOnError?: boolean,
): BucketSummary[] {
  return preserveOnError ? current : [];
}

export function bucketListWithVisibleBucket(
  buckets: BucketSummary[],
  bucketName: string,
  status: BucketSummary["status"],
): BucketSummary[] {
  return upsertVisibleBucket(buckets, bucketName, status);
}

export function bucketStatusBuckets(
  current: BucketSummary[],
  bucketName: string,
  status: BucketSummary["status"],
  error?: NormalizedError,
): BucketSummary[] {
  const index = current.findIndex((bucket) => bucket.name === bucketName);
  if (index === -1) {
    return [
      ...current,
      {
        name: bucketName,
        status,
        error: status === "error" ? error : undefined,
        manuallyPinned: true,
      },
    ];
  }
  const bucket = current[index]!;
  const next = [...current];
  next[index] = {
    ...bucket,
    status,
    error: status === "error" ? error : undefined,
  };
  return next;
}
