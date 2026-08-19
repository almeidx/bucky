import type { ObjectPageState } from "../../state/objectPageStore.js";

export const STALE_DELETE_BUCKET_STATUS =
  "Bucket context changed. Open the bucket menu again to continue.";

export function deleteBucketFailureStatus(removePinnedBucket: boolean, message: string): string {
  return `${deleteBucketOperationLabel(removePinnedBucket)} failed: ${message}`;
}

export function activeBucketClearFailureStatus(
  removePinnedBucket: boolean,
  message: string,
): string {
  return `${bucketClearFailureOperationLabel(
    removePinnedBucket,
  )}, but clearing the active tab failed: ${message}`;
}

export function deletedBucketCleanupFailureStatus(
  removePinnedBucket: boolean,
  bucketName: string,
  failures: string[],
): string {
  const completed = deletedBucketOperationLabel(removePinnedBucket);
  const recovery = removePinnedBucket
    ? "Reopen or repoint the affected saved tabs."
    : "The remote deletion succeeded; repair the saved pin or tabs instead of deleting the bucket again.";
  return `${completed} ${bucketName}, but local cleanup is incomplete: ${failures.join(" ")} ${recovery}`;
}

export function deletedBucketStatus(removePinnedBucket: boolean, bucketName: string): string {
  return `${deletedBucketOperationLabel(removePinnedBucket)} ${bucketName}.`;
}

export function deletedBucketObjectPage(
  removePinnedBucket: boolean,
  bucketName: string,
): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: `${deletedBucketStatus(removePinnedBucket, bucketName)} Choose a bucket.`,
    fullyLoaded: false,
  };
}

function deleteBucketOperationLabel(removePinnedBucket: boolean): string {
  return removePinnedBucket ? "Remove pinned bucket" : "Delete bucket";
}

function deletedBucketOperationLabel(removePinnedBucket: boolean): string {
  return removePinnedBucket ? "Removed pinned bucket" : "Deleted bucket";
}

function bucketClearFailureOperationLabel(removePinnedBucket: boolean): string {
  return removePinnedBucket ? "Removed pinned bucket" : "Bucket deleted";
}
